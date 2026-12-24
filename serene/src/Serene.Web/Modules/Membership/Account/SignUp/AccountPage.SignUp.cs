using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.DependencyInjection;
using Serene.Administration;
using System.Data.Common;
using System.IO;

namespace Serene.Membership.Pages;

public partial class AccountPage : Controller
{
    /// <summary>The hours that the link of an activation email works.</summary>
    private const int ActivateLinkHours = 3;

    [HttpGet]
    public ActionResult SignUp()
    {
        return View(MVC.Views.Membership.Account.SignUp.SignUpPage);
    }

    /// <summary>
    /// Checks whether the settings have the username as a super admin, which nobody can take by signing up.
    /// </summary>
    private bool IsSuperAdminUsername(string? username) =>
        (HttpContext.RequestServices.GetService<IOptions<PermissionServiceOptions>>()?.Value ?? new()).IsSuperAdmin(username);

    /// <summary>
    /// Checks that the values of a sign-up fit into the columns of the user, as the database would cut them or fail.
    /// </summary>
    private void ValidateSignUpLengths(SignUpRequest request)
    {
        void validate(StringField field, string? value)
        {
            if (value?.Length > field.Size)
                throw new ValidationError("MaxLength", field.PropertyName, string.Format(CultureInfo.CurrentCulture,
                    FormValidationTexts.MaxLength.ToString(Localizer), field.Size));
        }

        var fld = UserRow.Fields;
        validate(fld.Email, request.Email);
        validate(fld.DisplayName, request.DisplayName);
    }

    /// <summary>
    /// Checks the email address of a sign-up by the rule of the form, without the spaces around it.
    /// </summary>
    private void ValidateSignUpEmail(SignUpRequest request)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(request.Email);
        request.Email = request.Email.Trim();
        if (!ValidateEmailAttribute.Pattern.IsMatch(request.Email))
            throw new ValidationError("InvalidEmail", nameof(request.Email), FormValidationTexts.Email.ToString(Localizer));
    }

    /// <summary>
    /// Finds the user who signed up with an email address before, but didn't activate the account, e.g. as the email didn't
    /// arrive or its link is too old, so can sign up again. Returns null when nobody has the address, and throws when it is
    /// of another user, also of one who was active before and has a role or a permission.
    /// </summary>
    private UserRow? FindSignUpToRepeat(IDbConnection connection, string email)
    {
        var fld = UserRow.Fields;
        var normalizedUsername = BaseUserRetrieveService.NormalizeUsername(email);
        var normalizedEmail = BaseUserRetrieveService.NormalizeEmail(email);
        var users = connection.List<UserRow>(query => query
            .Select(fld.UserId, fld.NormalizedUsername, fld.NormalizedEmail, fld.Source, fld.PasswordHash, fld.IsActive, fld.UpdateUserId)
            .Where(fld.NormalizedUsername == normalizedUsername | fld.NormalizedEmail == normalizedEmail)
            .Take(2));

        if (users.Count == 0 && !IsSuperAdminUsername(email))
            return null;

        if (IsSuperAdminUsername(email) ||
            users is not [{ IsActive: 0, UpdateUserId: null, Source: "sign" } user] ||
            user.NormalizedUsername != normalizedUsername || user.NormalizedEmail != normalizedEmail ||
            HasRole(connection, user.UserId!.Value) ||
            connection.Exists<UserPermissionRow>(UserPermissionRow.Fields.UserId == user.UserId.Value))
            throw new ValidationError("EmailInUse", MembershipValidationTexts.EmailInUse.ToString(Localizer));

        // each one sends an email to the address; the limit of a caller is lower, so that others can't use up all of them
        var throttleKey = "SignUpAgain:" + user.UserId.Value.ToInvariant();
        if (!new Throttler(Cache.Memory, throttleKey + ":" + ClientAddressKey.Get(HttpContext.Connection.RemoteIpAddress),
                TimeSpan.FromMinutes(15), 3).Check() ||
            !new Throttler(Cache.Memory, throttleKey, TimeSpan.FromMinutes(15), 12).Check())
            throw new ValidationError("TooManyRequests", AccountRateLimitTexts.TooManyRequests.ToString(Localizer));

        return user;
    }

    private bool HasRole(IDbConnection connection, int userId)
    {
        BaseCriteria criteria = UserRoleRow.Fields.UserId == userId;
        // each user of the demo has this role at once, see SignUp
        if (HttpContext.RequestServices.GetService<IOptions<EnvironmentSettings>>()?.Value.IsPublicDemo == true &&
            connection.TryFirst<RoleRow>(RoleRow.Fields.RoleName == "Demo Users")?.RoleId is { } demoUsersRoleId)
            criteria &= UserRoleRow.Fields.RoleId != demoUsersRoleId;
        return connection.Exists<UserRoleRow>(criteria);
    }

    /// <summary>
    /// Adds the user of a sign-up, or replaces an earlier one that was not activated, see <see cref="FindSignUpToRepeat"/>.
    /// </summary>
    private int SaveSignUp(UnitOfWork uow, UserRow user, UserRow? earlier)
    {
        var connection = uow.Connection;
        try
        {
            if (earlier is null)
                return (int)connection.InsertAndGetID(user)!.Value;

            // nothing of the earlier one stays, like the links that were sent to set its password
            user.UserId = earlier.UserId;
            user.UpdateDate = null;
            if (UpdateNotActivated(connection, user, earlier))
            {
                Cache.InvalidateOnCommit(uow, UserRow.Fields);
                return user.UserId!.Value;
            }
        }
        catch (DbException) when (earlier is null)
        {
            // someone else signed up with the same address at the same time, and the username is unique
            uow.Dispose();
            if (!connection.Exists<UserRow>(UserRow.Fields.NormalizedUsername == user.NormalizedUsername!))
                throw;
        }

        throw new ValidationError("EmailInUse", MembershipValidationTexts.EmailInUse.ToString(Localizer));
    }

    /// <summary>
    /// Updates a user who signed up but is not activated, unless the user was activated, changed by an administrator, or
    /// signed up again since it was read.
    /// </summary>
    private static bool UpdateNotActivated(IDbConnection connection, UserRow update, UserRow current)
    {
        var fld = UserRow.Fields;
        return update.ToSqlUpdateById()
            .Where(fld.IsActive == 0 & fld.UpdateUserId.IsNull() & fld.PasswordHash == current.PasswordHash!)
            .Execute(connection, ExpectedRows.Ignore) == 1;
    }

    /// <summary>
    /// Gets the time of the last sign-up of a user, as the database has it. The link of an activation email has it too, so the
    /// link of an earlier sign-up with the same address doesn't activate a later one, but a new password doesn't matter.
    /// </summary>
    private static long GetSignUpTime(IDbConnection connection, int userId) =>
        connection.TryById<UserRow>(userId, query => query.Select(UserRow.Fields.InsertDate))?.InsertDate?.Ticks ?? 0;

    [HttpPost, JsonRequest, RequestSizeLimit(64 * 1024)]
    public Result<SignUpResponse> SignUp(SignUpRequest request,
        [FromServices] IEmailSender emailSender,
        [FromServices] IOptions<EnvironmentSettings> environmentOptions,
        [FromServices] IPasswordHashService passwordHash,
        [FromServices] IPermissionKeyLister permissionKeyLister,
        [FromServices] IPasswordStrengthValidator passwordStrengthValidator,
        [FromServices] IUserRetrieveService userRetriever)
    {
        return this.UseConnection(UserRow.Fields.ConnectionKey, connection =>
        {
            ArgumentNullException.ThrowIfNull(request);
            ArgumentException.ThrowIfNullOrWhiteSpace(request.Email);
            ValidateSignUpLengths(request);
            ValidateSignUpEmail(request);
            ArgumentException.ThrowIfNullOrEmpty(request.Password);

            passwordStrengthValidator.Validate(request.Password);
            ArgumentException.ThrowIfNullOrWhiteSpace(request.DisplayName);

            var earlier = FindSignUpToRepeat(connection, request.Email);
            // slow by design, so before the transaction
            var (hash, salt) = passwordHash.Hash(request.Password);
            using var uow = new UnitOfWork(connection);
            var displayName = request.DisplayName.TrimToEmpty();
            var email = request.Email;
            var username = request.Email;

            var userId = SaveSignUp(uow, new UserRow
            {
                Username = username,
                NormalizedUsername = BaseUserRetrieveService.NormalizeUsername(username),
                Source = "sign",
                DisplayName = displayName,
                Email = email,
                NormalizedEmail = BaseUserRetrieveService.NormalizeEmail(email),
                PasswordHash = hash,
                PasswordSalt = salt,
                IsActive = 0,
                InsertDate = DateTime.Now,
                InsertUserId = 1,
                LastDirectoryUpdate = DateTime.Now
            }, earlier);

            uow.Commit();

            userRetriever.RemoveCachedUser(userId.ToInvariant(), username, Cache);

            byte[] bytes;
            using (var ms = new MemoryStream())
            using (var bw = new BinaryWriter(ms))
            {
                bw.Write(DateTime.UtcNow.AddHours(ActivateLinkHours).ToBinary());
                bw.Write(userId);
                bw.Write(GetSignUpTime(connection, userId));
                bw.Flush();
                bytes = ms.ToArray();
            }

            var token = Convert.ToBase64String(HttpContext.RequestServices
                .GetDataProtector("Activate").Protect(bytes));

            var externalUrl = environmentOptions?.Value?.SiteExternalUrl.TrimToNull() ??
                Request.GetBaseUri().ToString();

            var activateLink = UriHelper.Combine(externalUrl, "Account/Activate?t=");
            activateLink += Uri.EscapeDataString(token);

            var emailModel = new ActivateEmailModel
            {
                Username = username,
                // not the display name, as the address isn't verified yet
                DisplayName = email,
                ActivateLink = activateLink,
                LinkHours = ActivateLinkHours
            };

            var emailSubject = SignUpFormTexts.ActivateEmailSubject.ToString(Localizer);
            var emailBody = TemplateHelper.RenderViewToString(HttpContext.RequestServices,
                MVC.Views.Membership.Account.SignUp.ActivateEmail, emailModel);

            ArgumentNullException.ThrowIfNull(emailSender);

            // after the commit, as the email server may be slow. If it fails the user can sign up again
            emailSender.Send(subject: emailSubject, body: emailBody, mailTo: email);

            if (environmentOptions?.Value.IsPublicDemo == true)
            {
                // in the demo environment we create a "Demo Users" role with all the available permissions
                // so that newly signed up users can view all pages like admin does
                var demoUsersRoleId = connection.TryFirst<RoleRow>(RoleRow.Fields.RoleName == "Demo Users")?.RoleId;
                if (demoUsersRoleId is null)
                {
                    demoUsersRoleId = Convert.ToInt32(connection.InsertAndGetID(new RoleRow
                    {
                        RoleName = "Demo Users",
                    }));

                    foreach (var permissionKey in permissionKeyLister.ListPermissionKeys(includeRoles: false))
                    {
                        connection.Insert(new RolePermissionRow
                        {
                            RoleId = demoUsersRoleId,
                            PermissionKey = permissionKey,
                        });
                    }
                }

                // someone who signed up again has it
                if (!connection.Exists<UserRoleRow>(UserRoleRow.Fields.UserId == userId & UserRoleRow.Fields.RoleId == demoUsersRoleId.Value))
                    connection.Insert(new UserRoleRow
                    {
                        UserId = userId,
                        RoleId = demoUsersRoleId
                    });

                return new SignUpResponse()
                {
                    DemoActivationLink = Url.Content("~/Account/Activate?t=" + Uri.EscapeDataString(token))
                };
            }

            return new SignUpResponse();
        });
    }

    /// <summary>
    /// Opens the link of an activation email. The user is active after typing the password on the sign-in page, as someone
    /// else may have signed up with this email address.
    /// </summary>
    [HttpGet]
    public ActionResult Activate(string t, [FromServices] ISqlConnections sqlConnections)
    {
        ArgumentNullException.ThrowIfNull(sqlConnections);

        using var connection = sqlConnections.NewFor<UserRow>();
        var user = FindUserToActivate(connection, t);
        if (user is null)
            return Error(MembershipValidationTexts.InvalidActivateToken.ToString(Localizer));

        return new RedirectResult("~/Account/Login?activated=" + Uri.EscapeDataString(user.Username!) +
            "&activation=" + Uri.EscapeDataString(t));
    }

    /// <summary>
    /// Activates a user who has just typed the right password on the sign-in page that the activation link opened.
    /// </summary>
    private void ActivateWithPassword(ISqlConnections sqlConnections, string token, string username, string? password)
    {
        using var connection = sqlConnections.NewFor<UserRow>();
        using var uow = new UnitOfWork(connection);
        var user = FindUserToActivate(uow.Connection, token);
        if (user is null || user.NormalizedUsername != BaseUserRetrieveService.NormalizeUsername(username))
            throw new ValidationError("InvalidActivateToken", MembershipValidationTexts.InvalidActivateToken.ToString(Localizer));

        // the password that was typed is checked again by what is in the database now, as someone else may have signed up with
        // the same address since it was checked, e.g. by a cached user
        if (HttpContext.RequestServices.GetRequiredService<IPasswordHashService>()
                .Verify(password, user.PasswordHash, user.PasswordSalt) == PasswordVerification.Failed ||
            !ActivateUser(uow, user))
            throw new ValidationError("InvalidActivateToken", MembershipValidationTexts.InvalidActivateToken.ToString(Localizer));

        uow.Commit();
    }

    /// <summary>
    /// Finds the user of an activation link, or returns null if the link is not valid, is too old, or was used before.
    /// </summary>
    private UserRow? FindUserToActivate(IDbConnection connection, string? token)
    {
        int userId;
        long? signUpTime;
        try
        {
            var bytes = HttpContext.RequestServices
                .GetDataProtector("Activate").Unprotect(Convert.FromBase64String(token!));

            using var ms = new MemoryStream(bytes);
            using var br = new BinaryReader(ms);
            var dt = DateTime.FromBinary(br.ReadInt64());
            if (dt < DateTime.UtcNow)
                return null;

            userId = br.ReadInt32();
            // the link that an earlier version sent doesn't have it
            signUpTime = ms.Position < ms.Length ? br.ReadInt64() : null;
        }
        catch (Exception)
        {
            return null;
        }

        var fld = UserRow.Fields;
        var user = connection.TryById<UserRow>(userId, query => query
            .Select(fld.UserId, fld.Username, fld.NormalizedUsername, fld.IsActive, fld.PasswordHash, fld.PasswordSalt, fld.UpdateUserId, fld.InsertDate));

        // one who was activated before, or whom an administrator changed, has it, so the link can't undo a deactivation
        return user is { IsActive: 0, UpdateUserId: null } &&
            (signUpTime is null || signUpTime == (user.InsertDate?.Ticks ?? 0)) ? user : null;
    }

    /// <summary>
    /// Activates a user that <see cref="FindUserToActivate"/> found, unless someone changed it meanwhile.
    /// </summary>
    private bool ActivateUser(IUnitOfWork uow, UserRow user)
    {
        Cache.InvalidateOnCommit(uow, UserRow.Fields);
        return UpdateNotActivated(uow.Connection, new UserRow
        {
            UserId = user.UserId,
            IsActive = 1,
            UpdateDate = DateTime.Now,
            UpdateUserId = user.UserId
        }, user);
    }
}