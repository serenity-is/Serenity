using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.DependencyInjection;
using System.Reflection;

namespace Serenity.Extensions;

/// <summary>
/// Base class for account password action pages, such as change password,
/// set password, forgot password, and reset password.
/// </summary>
[AllowDuringAccountSetup]
[NotDuringImpersonation]
public abstract class AccountPasswordActionsPageBase<TUserRow> : MembershipPageBase<TUserRow>
    where TUserRow : class, IRow, IIdRow, IEmailRow, IPasswordRow, new()
{
    /// <summary>
    /// The folder containing the password action module scripts.
    /// </summary>
    protected virtual string ModuleFolder => "~/Serenity.Extensions/esm/Modules/Membership/PasswordActions/";
    /// <summary>
    /// Gets the module script path for the specified key.
    /// </summary>
    /// <param name="key">The page key.</param>
    /// <returns>The module script path.</returns>
    protected virtual string ModulePath(string key) => ModuleFolder + key + "Page.js";

    /// <summary>
    /// Renders the change password page, or the set password page if the user has no password set.
    /// </summary>
    /// <param name="userRetriever">The user retrieve service.</param>
    /// <returns>The change password or set password page result.</returns>
    [HttpGet, PageAuthorize]
    public virtual ActionResult ChangePassword(
        [FromServices] IUserRetrieveService userRetriever)
    {
        if (userRetriever.GetUserDefinition(User) is IHasPassword hasPassword &&
            !hasPassword.HasPassword)
        {
            return SetPassword();
        }

        // a user who must change the password, e.g. one that an administrator set, is told why
        return this.PanelPage(new()
        {
            Module = ModulePath(nameof(ChangePassword)),
            PageTitle = ChangePasswordFormTexts.FormTitle,
            Options = userRetriever.GetUserDefinition(User) is IHasPasswordChangeRequired { PasswordChangeRequired: true } ?
                new { passwordChangeRequired = true } : null
        });
    }

    /// <summary>
    /// Renders the set password page.
    /// </summary>
    /// <returns>The set password page result.</returns>
    [HttpGet, PageAuthorize]
    public ActionResult SetPassword()
    {
        return this.PanelPage(new()
        {
            Module = ModulePath("SetPassword"),
            PageTitle = SetPasswordFormTexts.PageTitle
        });
    }

    /// <summary>
    /// Sends a reset password email to the current user, or returns a demo link in public demo mode.
    /// </summary>
    /// <param name="userRetriever">The user retrieve service.</param>
    /// <param name="emailSender">The email sender.</param>
    /// <param name="siteAbsoluteUrl">The site absolute URL service.</param>
    /// <param name="cache">The two level cache.</param>
    /// <param name="localizer">The text localizer.</param>
    /// <returns>The send reset password response.</returns>
    [HttpPost, ServiceAuthorize]
    public virtual ActionResult SendResetPassword(
        [FromServices] IUserRetrieveService userRetriever,
        [FromServices] IEmailSender emailSender,
        [FromServices] ISiteAbsoluteUrl siteAbsoluteUrl,
        [FromServices] ITwoLevelCache cache,
        [FromServices] ITextLocalizer localizer)
    {
        var userDefinition = userRetriever.GetUserDefinition(User) ??
            throw new ValidationError("Couldn't find user definition.");

#if (IsPublicDemo)
        return this.UseConnection(GetConnectionKey(), connection =>
        {
            var user = connection.TryFirst<TUserRow>(new TUserRow().GetIdField() == Convert.ToInt32(userDefinition.Id));
            if (user is null)
                throw new ValidationError("Couldn't find user.");

            return new SendResetPasswordResponse()
            {
                DemoLink = "/Account/ResetPassword?t=" + Uri.EscapeDataString(GenerateResetPasswordToken(user))
            };
        });
#else
        return ForgotPassword(new()
        {
            Email = userDefinition.Email
        }, emailSender, siteAbsoluteUrl, cache, localizer);
#endif
    }

    /// <summary>
    /// Changes the password of the current user after validating the old password and strength. A user without a password
    /// needs an elevation (see <see cref="IElevationHandler"/>) in place of the old one.
    /// </summary>
    /// <param name="request">The change password request.</param>
    /// <param name="cache">The two level cache.</param>
    /// <param name="passwordValidator">The password validator.</param>
    /// <param name="passwordStrengthValidator">The password strength validator.</param>
    /// <param name="userRetriever">The user retrieve service.</param>
    /// <param name="membershipOptions">The membership settings.</param>
    /// <param name="environmentOptions">The environment settings.</param>
    /// <param name="localizer">The text localizer.</param>
    /// <returns>The service response.</returns>
    [HttpPost, JsonRequest, ServiceAuthorize]
    public virtual Result<ServiceResponse> ChangePassword(ChangePasswordRequest request,
        [FromServices] ITwoLevelCache cache,
        [FromServices] IUserPasswordValidator passwordValidator,
        [FromServices] IPasswordStrengthValidator passwordStrengthValidator,
        [FromServices] IUserRetrieveService userRetriever,
        [FromServices] IOptions<MembershipSettings> membershipOptions,
        [FromServices] IOptions<EnvironmentSettings> environmentOptions,
        [FromServices] ITextLocalizer localizer)
    {
        var connectionKey = typeof(TUserRow).GetCustomAttribute<ConnectionKeyAttribute>()?.Value ?? DefaultConnectionAttribute.Key;

        return this.InTransaction(connectionKey, uow =>
        {
            ArgumentNullException.ThrowIfNull(request);
            ArgumentNullException.ThrowIfNull(passwordValidator);

            var username = User.Identity?.Name ?? "";

            var userDefinition = userRetriever.GetUserDefinition(User);

            if (userDefinition is not IHasPassword hasPassword ||
                hasPassword.HasPassword)
            {
                ArgumentException.ThrowIfNullOrEmpty(request.OldPassword);
                if (passwordValidator.Validate(ref username, request.OldPassword) != PasswordValidationResult.Valid)
                    throw new ValidationError("CurrentPasswordMismatch", localizer.Get("Validation.CurrentPasswordMismatch"));
            }
            else
            {
                // there is no password to prove that it is the user, not someone who found the session open, so it needs an
                // elevation, e.g. with the external provider; the set password page sends an email with a link instead
                var elevation = HttpContext.RequestServices.GetService<IElevationHandler>() ??
                    throw new ValidationError(DefaultElevationHandler.RequiresElevationCode, DefaultElevationHandler.NoPasswordArgument,
                        SetPasswordFormTexts.ElevatedActionsMessage.ToString(localizer));
                elevation.ValidateElevationToken();
            }

            if (request.ConfirmPassword != request.NewPassword)
                throw new ValidationError("PasswordConfirmMismatch", localizer.Get("Validation.PasswordConfirm"));

            request.NewPassword ??= "";
            passwordStrengthValidator.Validate(request.NewPassword);

            var salt = GenerateSalt(membershipOptions.Value);
            var hash = CalculateHash(request.NewPassword, salt);
            var userId = User.GetIdentifier();
#if (IsPublicDemo)
            if (userId?.ToString() == "1")
                throw new ValidationError("Sorry, but no changes are allowed in public demo on ADMIN user!");
#endif

            var row = new TUserRow();
            row.GetIdField().AsInvariant(row, userId);
            if (row is IUpdateDateRow updateDateRow)
                updateDateRow.UpdateDateField[row] = DateTime.UtcNow;
            row.PasswordHashField[row] = hash;
            row.PasswordSaltField[row] = salt;
            if (row is IPasswordChangeRequiredRow changeRequiredRow)
                changeRequiredRow.PasswordChangeRequiredField[row] = false;
            uow.Connection.UpdateById(row);

            cache.InvalidateOnCommit(uow, row.Fields);
            PublishPasswordChanged(uow, userId);

            return new ServiceResponse();
        });
    }

    /// <summary>
    /// Renders the forgot password page.
    /// </summary>
    /// <returns>The forgot password page result.</returns>
    [HttpGet]
    public virtual ActionResult ForgotPassword()
    {
        return this.PanelPage(GetForgotPasswordPageModel());
    }

    /// <summary>
    /// Gets the module page model for the forgot password page.
    /// </summary>
    /// <returns>The forgot password page model.</returns>
    protected virtual ModulePageModel GetForgotPasswordPageModel()
    {
        return new ModulePageModel()
        {
            Module = ModulePath(nameof(ForgotPassword)),
            PageTitle = ForgotPasswordFormTexts.FormTitle,
            Layout = "_LayoutNoNavigation"
        };
    }

    /// <summary>
    /// Sends a reset password email to the user with the specified email address, up to
    /// <see cref="ForgotPasswordLimit"/> times in <see cref="ForgotPasswordLimitDuration"/>. The response doesn't tell
    /// whether an email is sent.
    /// </summary>
    /// <param name="request">The forgot password request.</param>
    /// <param name="emailSender">The email sender.</param>
    /// <param name="siteAbsoluteUrl">The site absolute URL service.</param>
    /// <param name="cache">The two level cache.</param>
    /// <param name="localizer">The text localizer.</param>
    /// <returns>The service response.</returns>
    [HttpPost, JsonRequest, RequestSizeLimit(64 * 1024)]
    public virtual Result<ServiceResponse> ForgotPassword(ForgotPasswordRequest request,
        [FromServices] IEmailSender emailSender,
        [FromServices] ISiteAbsoluteUrl siteAbsoluteUrl,
        [FromServices] ITwoLevelCache cache,
        [FromServices] ITextLocalizer localizer)
    {
        return this.InTransaction(GetConnectionKey(), uow =>
        {
            ArgumentNullException.ThrowIfNull(request);
            ArgumentException.ThrowIfNullOrEmpty(request.Email);

            var fieldsRow = new TUserRow();

            var user = uow.Connection.TryFirst<TUserRow>(fieldsRow is INormalizedEmailRow normalizedEmailRow
                ? normalizedEmailRow.NormalizedEmailField == BaseUserRetrieveService.NormalizeEmail(request.Email)
                : fieldsRow.EmailField == request.Email);
            if (user == null)
                return new ServiceResponse();

            // before the update date is changed, so the link of the last email keeps working
            if (ForgotPasswordLimit > 0 && !new Throttler(cache.Memory, "ForgotPassword:" +
                    Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture),
                    ForgotPasswordLimitDuration, ForgotPasswordLimit).Check())
                return new ServiceResponse();

            var updateRow = new TUserRow();
            if (updateRow is IUpdateDateRow updateDateRow && updateDateRow.UpdateDateField is not null)
            {
                // set update date to make sure only the latest reset token can be used
                updateRow.GetIdField().AsObject(updateRow, user.GetIdField().AsObject(user));
                updateDateRow.UpdateDateField[user] = DateTime.UtcNow;
                updateDateRow.UpdateDateField.AsObject(updateRow, updateDateRow.UpdateDateField.AsObject(user));
                uow.Connection.UpdateById(updateRow);
                cache.InvalidateOnCommit(uow, user.Fields);
            }

            var token = GenerateResetPasswordToken(user);
            var externalUrl = siteAbsoluteUrl.GetExternalUrl();
            var resetLink = UriHelper.Combine(externalUrl, "Account/ResetPassword?t=");
            resetLink += Uri.EscapeDataString(token);

            var displayNameField = (fieldsRow as IDisplayNameRow)?.DisplayNameField ??
                fieldsRow.NameField as StringField ??
                fieldsRow.EmailField;

            var emailModel = new ResetPasswordEmailModel
            {
                DisplayName = displayNameField[user],
                ResetLink = resetLink,
                LinkHours = ResetPasswordTokenLifetime.TotalHours
            };

            // with the title of the site, like the other emails of the account
            var siteTitle = localizer.TryGet("Navigation.SiteTitle");
            var emailSubject = ResetPasswordFormTexts.EmailSubject.ToString(localizer);
            if (!string.IsNullOrEmpty(siteTitle))
                emailSubject = siteTitle + ": " + emailSubject;
            var emailBody = TemplateHelper.RenderViewToString(HttpContext.RequestServices,
                MVC.Views.Membership.PasswordActions.ResetPasswordEmail, emailModel);

            ArgumentNullException.ThrowIfNull(emailSender);

            emailSender.Send(subject: emailSubject, body: emailBody, mailTo: null, new EmailSendOptions
            {
                Purpose = EmailPurposes.PasswordReset,
                Template = MVC.Views.Membership.PasswordActions.ResetPasswordEmail,
                Sensitive = true,
                Recipients = [new EmailRecipient(user.EmailField[user]!)
                {
                    DisplayName = emailModel.DisplayName,
                    UserId = user.GetIdField().AsObject(user)
                }]
            });

            // by the user, or by an administrator for the user; after the commit, as the publisher reads the user with a
            // connection of its own, which would wait for the lock of the row that this transaction updated
            HttpContext?.RequestServices?.GetService<IAccountEventPublisher>()?.Publish(new AccountEvent
            {
                Kind = AccountEventKind.PasswordResetRequested,
                UserId = Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture)
            }, uow);

            return new ServiceResponse();
        });
    }

    /// <summary>
    /// Tells the account event handlers, e.g. the one that emails the user, that the password of a user was changed, when
    /// the transaction is committed, if there is an <see cref="IAccountEventPublisher"/>.
    /// </summary>
    /// <param name="uow">The unit of work of the change.</param>
    /// <param name="userId">The ID of the user.</param>
    protected virtual void PublishPasswordChanged(IUnitOfWork uow, string? userId)
    {
        if (string.IsNullOrEmpty(userId))
            return;

        HttpContext?.RequestServices?.GetService<IAccountEventPublisher>()?.Publish(new AccountEvent
        {
            Kind = AccountEventKind.PasswordChanged,
            UserId = userId
        }, uow);
    }

    /// <summary>
    /// How many reset password emails a user can get in <see cref="ForgotPasswordLimitDuration"/>, whoever asks for them,
    /// 3 by default. Zero or less means no limit.
    /// </summary>
    protected virtual int ForgotPasswordLimit => 3;

    /// <summary>
    /// The duration of <see cref="ForgotPasswordLimit"/>, 15 minutes by default.
    /// </summary>
    protected virtual TimeSpan ForgotPasswordLimitDuration => TimeSpan.FromMinutes(15);

    /// <summary>
    /// How long a reset password link works, 3 hours by default.
    /// </summary>
    protected virtual TimeSpan ResetPasswordTokenLifetime => TimeSpan.FromHours(3);

    /// <summary>
    /// Generates a protected reset password token for the specified user.
    /// </summary>
    /// <param name="user">The user row.</param>
    /// <returns>The reset password token.</returns>
    protected virtual string GenerateResetPasswordToken(TUserRow user)
    {
        return HttpContext.RequestServices.GetDataProtector("ResetPassword").ProtectBinary(bw =>
        {
            bw.Write(DateTime.UtcNow.Add(ResetPasswordTokenLifetime).ToBinary());
            bw.Write(Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture) ?? "");
            bw.Write(GetNonceFor(user));
        });
    }

    /// <summary>
    /// Validates the reset token and renders the reset password page if it is valid.
    /// </summary>
    /// <param name="t">The reset token.</param>
    /// <param name="sqlConnections">The SQL connections.</param>
    /// <param name="localizer">The text localizer.</param>
    /// <param name="options">The membership settings.</param>
    /// <returns>The reset password page or an error result.</returns>
    [HttpGet]
    public virtual IActionResult ResetPassword(string t,
        [FromServices] ISqlConnections sqlConnections,
        [FromServices] ITextLocalizer localizer,
        [FromServices] IOptions<MembershipSettings> options)
    {
        object userId;
        int nonce;
        try
        {
            using var br = HttpContext.RequestServices.GetDataProtector("ResetPassword").UnprotectBinary(t);
            var dt = DateTime.FromBinary(br.ReadInt64());
            if (dt < DateTime.UtcNow)
                return Error(ChangePasswordValidationTexts.InvalidResetToken.ToString(localizer));

            userId = new TUserRow().GetIdField().ConvertValue(br.ReadString(), CultureInfo.InvariantCulture)!;
            nonce = br.ReadInt32();
        }
        catch (Exception)
        {
            return Error(ChangePasswordValidationTexts.InvalidResetToken.ToString(localizer));
        }

        using (var connection = sqlConnections.NewFor<TUserRow>())
        {
            var user = connection.TryById<TUserRow>(userId);
            if (user == null || nonce != GetNonceFor(user))
                return Error(ChangePasswordValidationTexts.InvalidResetToken.ToString(localizer));
        }

        return this.PanelPage(GetResetPasswordPageModel(t, options.Value));
    }

    /// <summary>
    /// Gets the module page model for the reset password page.
    /// </summary>
    /// <param name="token">The reset token.</param>
    /// <param name="settings">The membership settings.</param>
    /// <returns>The reset password page model.</returns>
    protected virtual ModulePageModel GetResetPasswordPageModel(string token, MembershipSettings settings)
    {
        return new()
        {
            Module = ModulePath(nameof(ResetPassword)),
            PageTitle = ResetPasswordFormTexts.FormTitle,
            Layout = "_LayoutNoNavigation",
            Options = new ResetPasswordOptions
            {
                token = token,
                minPasswordLength = settings.MinPasswordLength
            }
        };
    }

    private const string ResetPasswordPurpose = "ResetPassword";

    /// <summary>
    /// Resets the password of the user identified by the reset token.
    /// </summary>
    /// <param name="request">The reset password request.</param>
    /// <param name="cache">The two level cache.</param>
    /// <param name="sqlConnections">The SQL connections.</param>
    /// <param name="localizer">The text localizer.</param>
    /// <param name="passwordStrengthValidator">The password strength validator.</param>
    /// <param name="environmentOptions">The environment settings.</param>
    /// <param name="membershipOptions">The membership settings.</param>
    /// <returns>The reset password response.</returns>
    [HttpPost, JsonRequest, RequestSizeLimit(64 * 1024)]
    public virtual Result<ResetPasswordResponse> ResetPassword(ResetPasswordRequest request,
        [FromServices] ITwoLevelCache cache,
        [FromServices] ISqlConnections sqlConnections,
        [FromServices] ITextLocalizer localizer,
        [FromServices] IPasswordStrengthValidator passwordStrengthValidator,
        [FromServices] IOptions<EnvironmentSettings> environmentOptions,
        [FromServices] IOptions<MembershipSettings> membershipOptions)
    {
        return this.InTransaction(GetConnectionKey(), uow =>
        {
            ArgumentNullException.ThrowIfNull(request);
            ArgumentException.ThrowIfNullOrEmpty(request.Token);

            using var br = HttpContext.RequestServices.GetDataProtector(ResetPasswordPurpose)
                .UnprotectBinary(request.Token);

            var dt = DateTime.FromBinary(br.ReadInt64());
            if (dt < DateTime.UtcNow)
                throw new ValidationError(ChangePasswordValidationTexts.InvalidResetToken.ToString(localizer));

            var userId = new TUserRow().GetIdField().ConvertValue(br.ReadString(), CultureInfo.InvariantCulture);
            var nonce = br.ReadInt32();

            ArgumentNullException.ThrowIfNull(sqlConnections);

            TUserRow? user = uow.Connection.TryById<TUserRow>(userId!);
            if (user == null || nonce != GetNonceFor(user))
                throw new ValidationError(ChangePasswordValidationTexts.InvalidResetToken.ToString(localizer));

            if (request.ConfirmPassword != request.NewPassword)
                throw new ValidationError("PasswordConfirmMismatch", localizer.Get("Validation.PasswordConfirm"));

            request.NewPassword ??= "";
            passwordStrengthValidator.Validate(request.NewPassword);

            var salt = GenerateSalt(membershipOptions.Value);
            var hash = CalculateHash(request.NewPassword, salt);
#if (IsPublicDemo)
            if (user.GetIdField().AsObject(user)?.ToString() == "1")
                throw new ValidationError("Sorry, but no changes are allowed in public demo on ADMIN user!");
#endif
            var row = new TUserRow();
            row.GetIdField().AsObject(row, user.GetIdField().AsObject(user));
            if (row is IUpdateDateRow updateDateRow)
                updateDateRow.UpdateDateField[row] = DateTime.UtcNow;
            row.PasswordHashField[row] = hash;
            row.PasswordSaltField[row] = salt;
            if (row is IPasswordChangeRequiredRow changeRequiredRow)
                changeRequiredRow.PasswordChangeRequiredField[row] = false;
            uow.Connection.UpdateById(row);

            cache.InvalidateOnCommit(uow, row.Fields);
            PublishPasswordChanged(uow, Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture));

            return new ResetPasswordResponse
            {
                RedirectHome = User.IsLoggedIn()
            };
        });
    }
}