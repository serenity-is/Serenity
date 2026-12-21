using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.DependencyInjection;
using Serene.Administration;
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

    [HttpPost, JsonRequest, RequestSizeLimit(64 * 1024)]
    public Result<SignUpResponse> SignUp(SignUpRequest request,
        [FromServices] IEmailSender emailSender,
        [FromServices] IOptions<EnvironmentSettings> environmentOptions,
        [FromServices] IPermissionKeyLister permissionKeyLister,
        [FromServices] IPasswordStrengthValidator passwordStrengthValidator,
        [FromServices] IUserRetrieveService userRetriever)
    {
        return this.UseConnection(UserRow.Fields.ConnectionKey, connection =>
        {
            ArgumentNullException.ThrowIfNull(request);
            ArgumentException.ThrowIfNullOrWhiteSpace(request.Email);
            ArgumentException.ThrowIfNullOrEmpty(request.Password);

            passwordStrengthValidator.Validate(request.Password);
            ArgumentException.ThrowIfNullOrWhiteSpace(request.DisplayName);

            if (IsSuperAdminUsername(request.Email) || connection.Exists<UserRow>(
                    UserRow.Fields.NormalizedUsername == BaseUserRetrieveService.NormalizeUsername(request.Email) |
                    UserRow.Fields.NormalizedEmail == BaseUserRetrieveService.NormalizeEmail(request.Email)))
            {
                throw new ValidationError("EmailInUse", MembershipValidationTexts.EmailInUse.ToString(Localizer));
            }

            using var uow = new UnitOfWork(connection);
            string? salt = null;
            var hash = UserHelper.GenerateHash(request.Password!, ref salt);
            var displayName = request.DisplayName.TrimToEmpty();
            var email = request.Email;
            var username = request.Email;

            var fld = UserRow.Fields;
            var userId = (int)connection.InsertAndGetID(new UserRow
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
            })!.Value;

            byte[] bytes;
            using (var ms = new MemoryStream())
            using (var bw = new BinaryWriter(ms))
            {
                bw.Write(DateTime.UtcNow.AddHours(ActivateLinkHours).ToBinary());
                bw.Write(userId);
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
                DisplayName = displayName,
                ActivateLink = activateLink,
                LinkHours = ActivateLinkHours
            };

            var emailSubject = SignUpFormTexts.ActivateEmailSubject.ToString(Localizer);
            var emailBody = TemplateHelper.RenderViewToString(HttpContext.RequestServices,
                MVC.Views.Membership.Account.SignUp.ActivateEmail, emailModel);

            ArgumentNullException.ThrowIfNull(emailSender);

            emailSender.Send(subject: emailSubject, body: emailBody, mailTo: email);

            uow.Commit();

            userRetriever.RemoveCachedUser(userId.ToInvariant(), username, Cache);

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

    [HttpGet]
    public ActionResult Activate(string t, [FromServices] ISqlConnections sqlConnections)
    {
        ArgumentNullException.ThrowIfNull(sqlConnections);

        using var connection = sqlConnections.NewFor<UserRow>();
        using var uow = new UnitOfWork(connection);
        int userId;
        try
        {
            var bytes = HttpContext.RequestServices
                .GetDataProtector("Activate").Unprotect(Convert.FromBase64String(t));

            using var ms = new MemoryStream(bytes);
            using var br = new BinaryReader(ms);
            var dt = DateTime.FromBinary(br.ReadInt64());
            if (dt < DateTime.UtcNow)
                return Error(MembershipValidationTexts.InvalidActivateToken.ToString(Localizer));

            userId = br.ReadInt32();
        }
        catch (Exception)
        {
            return Error(MembershipValidationTexts.InvalidActivateToken.ToString(Localizer));
        }

        var user = uow.Connection.TryById<UserRow>(userId);
        if (user == null || user.IsActive != 0)
            return Error(MembershipValidationTexts.InvalidActivateToken.ToString(Localizer));

        uow.Connection.UpdateById(new UserRow
        {
            UserId = user.UserId!.Value,
            IsActive = 1
        });

        Cache.InvalidateOnCommit(uow, UserRow.Fields);
        uow.Commit();

        return new RedirectResult("~/Account/Login?activated=" + Uri.EscapeDataString(user.Email!));
    }
}
