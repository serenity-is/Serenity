using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.DependencyInjection;
using System.Reflection;
using System.Runtime.ExceptionServices;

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
        if (GetPasswordChangeDenial(User.GetIdentifier()) is { } denial)
            return Error(denial);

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
        if (GetPasswordChangeDenial(User.GetIdentifier()) is { } denial)
            return Error(denial);

        return this.PanelPage(new()
        {
            Module = ModulePath("SetPassword"),
            PageTitle = SetPasswordFormTexts.PageTitle
        });
    }

    /// <summary>
    /// Gets why a user can't change or reset the password here, e.g. as it is the one of a directory, or null when the user
    /// can. By default it asks the <see cref="IPasswordChangePolicy"/>s.
    /// </summary>
    /// <param name="userId">The ID of the user.</param>
    /// <returns>The message, or null.</returns>
    protected virtual string? GetPasswordChangeDenial(string? userId) =>
        HttpContext?.RequestServices?.GetPasswordChangeDenial(userId);

    private void ValidatePasswordChange(string? userId)
    {
        if (GetPasswordChangeDenial(userId) is { } denial)
            throw new ValidationError(PasswordChangePolicyExtensions.PasswordChangeDeniedCode, denial);
    }

    private static ValidationError NewPasswordSameAsOld(ITextLocalizer localizer) => new("PasswordSameAsOld",
        nameof(ChangePasswordRequest.NewPassword), ChangePasswordValidationTexts.NewPasswordSameAsOld.ToString(localizer));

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
        if (GetPasswordChangeDenial(userDefinition.Id) != null)
            return this.ExecuteMethod(() =>
            {
                ValidatePasswordChange(userDefinition.Id);
                return new SendResetPasswordResponse();
            });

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
        // another user may have the same email address
        resetOnlyUserId = userDefinition.Id;
        try
        {
            return ForgotPassword(new()
            {
                Email = userDefinition.Email
            }, emailSender, siteAbsoluteUrl, cache, localizer);
        }
        finally
        {
            resetOnlyUserId = null;
        }
#endif
    }

#if !(IsPublicDemo)
    /// <summary>
    /// The user that the current user asks a link for, see <see cref="SendResetPassword"/>, instead of the ones that have
    /// the email address. The public demo returns the link without an email.
    /// </summary>
    private string? resetOnlyUserId;
#endif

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

            ValidatePasswordChange(User.GetIdentifier());
            var username = User.Identity?.Name ?? "";

            var userDefinition = userRetriever.GetUserDefinition(User);

            if (userDefinition is not IHasPassword hasPassword ||
                hasPassword.HasPassword)
            {
                ArgumentException.ThrowIfNullOrEmpty(request.OldPassword);
                if (passwordValidator.Validate(ref username, request.OldPassword) != PasswordValidationResult.Valid)
                    throw new ValidationError("CurrentPasswordMismatch", localizer.Get("Validation.CurrentPasswordMismatch"));

                // one that an administrator gave would still be known to others
                if (string.Equals(request.NewPassword, request.OldPassword, StringComparison.Ordinal))
                    throw NewPasswordSameAsOld(localizer);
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

            var (hash, salt) = HashPassword(request.NewPassword, membershipOptions.Value);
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
    /// <see cref="ForgotPasswordLimit"/> times in <see cref="ForgotPasswordLimitDuration"/>. When there are more than one,
    /// see <see cref="FindUsersToReset"/>, the email has a link for each, and each different address gets an email of its own.
    /// The response doesn't tell whether an email is sent.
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

            // the limit is checked before the update date is changed, so the links of the last email keep working
            var users = FindUsersToReset(uow.Connection, request.Email)
                .Where(user => ForgotPasswordLimit <= 0 || new Throttler(cache.Memory, "ForgotPassword:" +
                    Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture),
                    ForgotPasswordLimitDuration, ForgotPasswordLimit).Check())
                .ToList();
            if (users.Count == 0)
                return new ServiceResponse();

            // the links have a hash of the date, so it is one that every database stores as it is, e.g. a MySQL DATETIME
            // has no fraction and is rounded to the nearest second
            var now = DateTime.UtcNow;
            now = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerSecond));
            var externalUrl = siteAbsoluteUrl.GetExternalUrl();
            var links = new List<(TUserRow User, ResetPasswordEmailLink Link)>();
            foreach (var user in users)
            {
                var updateRow = new TUserRow();
                if (updateRow is IUpdateDateRow updateDateRow && updateDateRow.UpdateDateField is not null)
                {
                    // set update date to make sure only the latest reset token can be used
                    updateRow.GetIdField().AsObject(updateRow, user.GetIdField().AsObject(user));
                    updateDateRow.UpdateDateField[user] = now;
                    updateDateRow.UpdateDateField.AsObject(updateRow, updateDateRow.UpdateDateField.AsObject(user));
                    uow.Connection.UpdateById(updateRow);
                    cache.InvalidateOnCommit(uow, user.Fields);
                }

                links.Add((user, new ResetPasswordEmailLink
                {
                    Username = user.NameField is { } nameField ? Convert.ToString(nameField.AsObject(user), CultureInfo.InvariantCulture) : null,
                    ResetLink = UriHelper.Combine(externalUrl, "Account/ResetPassword?t=") +
                        Uri.EscapeDataString(GenerateResetPasswordToken(user))
                }));
            }

            // with the title of the site, like the other emails of the account
            var siteTitle = localizer.TryGet("Navigation.SiteTitle");
            var emailSubject = ResetPasswordFormTexts.EmailSubject.ToString(localizer);
            if (!string.IsNullOrEmpty(siteTitle))
                emailSubject = siteTitle + ": " + emailSubject;

            ArgumentNullException.ThrowIfNull(emailSender);

            // the links of a user only go to the address of that user, where only the two cases of a letter are the same
            var emails = links.GroupBy(x =>
            {
                var email = x.User.EmailField[x.User]!.Trim();
                return (email.ToLowerInvariant(), email.ToUpperInvariant());
            }).Select(group =>
            {
                var first = group.First().User;
                var displayNameField = (first as IDisplayNameRow)?.DisplayNameField ??
                    first.NameField as StringField ??
                    first.EmailField;
                var displayName = displayNameField[first];
                var isActiveField = (first as IIsActiveRow)?.IsActiveField;

                var emailModel = new ResetPasswordEmailModel
                {
                    // the users of a shared address may be different people, and the address may not be verified yet
                    DisplayName = group.All(x => displayNameField[x.User] == displayName &&
                        (isActiveField is null || isActiveField[x.User] == 1)) ? displayName : first.EmailField[first],
                    ResetLink = group.First().Link.ResetLink,
                    Links = group.Select(x => x.Link).ToList(),
                    LinkHours = ResetPasswordTokenLifetime.TotalHours
                };

                return (Body: TemplateHelper.RenderViewToString(HttpContext.RequestServices,
                    MVC.Views.Membership.PasswordActions.ResetPasswordEmail, emailModel),
                    Recipient: new EmailRecipient(first.EmailField[first]!)
                    {
                        DisplayName = emailModel.DisplayName,
                        UserId = group.Count() == 1 ? first.GetIdField().AsObject(first) : null
                    });
            }).ToList();

            // by the user, or by an administrator for the user; after the commit, as the publisher reads the user with a
            // connection of its own, which would wait for the lock of the row that this transaction updated
            foreach (var user in users)
            {
                HttpContext?.RequestServices?.GetService<IAccountEventPublisher>()?.Publish(new AccountEvent
                {
                    Kind = AccountEventKind.PasswordResetRequested,
                    UserId = Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture)
                }, uow);
            }

            // after the commit, as the email server may be slow, and the email queue writes with a connection of its own, which
            // would wait for this transaction in a database that has one writer, e.g. SQLite. It is the last one, as it fails
            // when the email can't be sent, and the ones after it would not run
            uow.OnCommit += () =>
            {
                ExceptionDispatchInfo? error = null;
                foreach (var (body, recipient) in emails)
                {
                    try
                    {
                        emailSender.Send(subject: emailSubject, body: body, mailTo: null, new EmailSendOptions
                        {
                            Purpose = EmailPurposes.PasswordReset,
                            Template = MVC.Views.Membership.PasswordActions.ResetPasswordEmail,
                            Sensitive = true,
                            Recipients = [recipient]
                        });
                    }
                    catch (Exception ex)
                    {
                        // an address that can't be reached doesn't stop the emails to the others
                        error ??= ExceptionDispatchInfo.Capture(ex);
                    }
                }
                error?.Throw();
            };

            return new ServiceResponse();
        });
    }

    /// <summary>
    /// Finds the users that a reset password email has links for: the active ones with the email address, as more than one
    /// can have it, up to <see cref="ForgotPasswordMaxUsers"/>. When none of them is active it is the first one, who may
    /// not have activated the account yet.
    /// </summary>
    /// <param name="connection">The connection.</param>
    /// <param name="email">The email address.</param>
    /// <returns>The users, none if there is no such user.</returns>
    protected virtual IReadOnlyList<TUserRow> FindUsersToReset(IDbConnection connection, string email)
    {
        var row = new TUserRow();
#if !(IsPublicDemo)
        if (resetOnlyUserId != null)
            return connection.TryById<TUserRow>(row.GetIdField().ConvertValue(resetOnlyUserId, CultureInfo.InvariantCulture)!) is { } own ? [own] : [];
#endif

        var normalizedEmail = BaseUserRetrieveService.NormalizeEmail(email.Trim());
        BaseCriteria criteria = row is INormalizedEmailRow normalizedEmailRow
            ? normalizedEmailRow.NormalizedEmailField == normalizedEmail
            : row.EmailField == email;

        // the database may also find an address that is only similar, e.g. in a collation that ignores the accents
        bool isSameEmail(TUserRow user) => string.Equals(BaseUserRetrieveService.NormalizeEmail(user.EmailField[user]?.Trim()),
            normalizedEmail, StringComparison.Ordinal);

        if (row is IIsActiveRow { IsActiveField: { } isActiveField })
        {
            var active = connection.List<TUserRow>(query => query
                .SelectTableFields()
                .Where(criteria & isActiveField == 1)
                .OrderBy(row.GetIdField())
                .Take(ForgotPasswordMaxUsers)).FindAll(isSameEmail);
            if (active.Count > 0)
                return active;
        }

        return connection.List<TUserRow>(query => query
            .SelectTableFields()
            .Where(criteria)
            .OrderBy(row.GetIdField())
            .Take(ForgotPasswordMaxUsers)).Find(isSameEmail) is { } first ? [first] : [];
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
    /// How many users with the same email address a reset password email can have links for, 20 by default.
    /// </summary>
    protected virtual int ForgotPasswordMaxUsers => 20;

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
        return HttpContext.RequestServices.GetDataProtector(ResetPasswordPurpose).ProtectBinary(bw =>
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
        using (var connection = sqlConnections.NewFor<TUserRow>())
        {
            if (FindUserByResetToken(connection, t) is not { } user)
                return Error(ChangePasswordValidationTexts.InvalidResetToken.ToString(localizer));

            // told here, and not by the forgot password page, where anybody can type an address
            if (GetPasswordChangeDenial(Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture)) is { } denial)
                return Error(denial);
        }

        return this.PanelPage(GetResetPasswordPageModel(t, options.Value));
    }

    /// <summary>
    /// Finds the user of a reset token, or returns null if it is not valid, is too old, or is not the last one of the user.
    /// </summary>
    private TUserRow? FindUserByResetToken(IDbConnection connection, string? token)
    {
        object? userId;
        int nonce;
        try
        {
            using var br = HttpContext.RequestServices.GetDataProtector(ResetPasswordPurpose).UnprotectBinary(token!);
            if (DateTime.FromBinary(br.ReadInt64()) < DateTime.UtcNow)
                return null;

            userId = new TUserRow().GetIdField().ConvertValue(br.ReadString(), CultureInfo.InvariantCulture);
            nonce = br.ReadInt32();
        }
        catch (Exception)
        {
            return null;
        }

        return userId != null && connection.TryById<TUserRow>(userId) is { } user && nonce == GetNonceFor(user) ? user : null;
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

            ArgumentNullException.ThrowIfNull(sqlConnections);

            var user = FindUserByResetToken(uow.Connection, request.Token) ??
                throw new ValidationError(ChangePasswordValidationTexts.InvalidResetToken.ToString(localizer));
            ValidatePasswordChange(Convert.ToString(user.GetIdField().AsObject(user), CultureInfo.InvariantCulture));

            if (request.ConfirmPassword != request.NewPassword)
                throw new ValidationError("PasswordConfirmMismatch", localizer.Get("Validation.PasswordConfirm"));

            request.NewPassword ??= "";
            passwordStrengthValidator.Validate(request.NewPassword);

            // otherwise a link would be a way around the check of the change password page
            if (user is IPasswordChangeRequiredRow requiredRow && requiredRow.PasswordChangeRequiredField[user] == true &&
                HttpContext.RequestServices.GetService<IPasswordHashService>() is { } passwordHash &&
                passwordHash.Verify(request.NewPassword, user.PasswordHashField[user], user.PasswordSaltField[user]) != PasswordVerification.Failed)
                throw NewPasswordSameAsOld(localizer);

            var (hash, salt) = HashPassword(request.NewPassword, membershipOptions.Value);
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