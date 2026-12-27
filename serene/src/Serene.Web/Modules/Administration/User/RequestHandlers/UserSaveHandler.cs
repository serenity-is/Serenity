using MyRow = Serene.Administration.UserRow;

namespace Serene.Administration;

public interface IUserSaveHandler : ISaveHandlerAsync<MyRow> { }

public class UserSaveHandler(IRequestContext context, IPasswordStrengthValidator passwordStrengthValidator,
    IPermissionGrantValidator grants, IOptions<EnvironmentSettings> environmentOptions, IOptions<PermissionServiceOptions>? permissionOptions = null,
    IPasswordHashService? passwordHash = null, IEnumerable<IPasswordChangePolicy>? passwordPolicies = null)
    : SaveRequestHandlerAsync<MyRow>(context), IUserSaveHandler
{
    private string? password;
    private readonly IPasswordStrengthValidator passwordStrengthValidator = passwordStrengthValidator ??
        throw new ArgumentNullException(nameof(passwordStrengthValidator));
    private readonly IOptions<EnvironmentSettings> environmentOptions = environmentOptions ??
        throw new ArgumentNullException(nameof(environmentOptions));
    private readonly IPermissionGrantValidator grants = grants ?? throw new ArgumentNullException(nameof(grants));
    private readonly IPasswordHashService passwordHash = passwordHash ?? new PasswordHashService();

    protected override void GetEditableFields(HashSet<Field> editable)
    {
        base.GetEditableFields(editable);

        if (!Permissions.HasPermission(PermissionKeys.Security))
        {
            var fld = MyRow.Fields; 
            editable.Remove(fld.Source);
            editable.Remove(fld.IsActive);
        }
    }

    private static async Task<string> ValidateUsernameAsync(IDbConnection connection, string username,
        int? existingUserId, ITextLocalizer localizer, CancellationToken cancellationToken = default)
    {
        var fld = MyRow.Fields;
        username = username.TrimToNull() ?? throw DataValidation.RequiredError(fld.Username, localizer);
        if (!UserHelper.IsValidUsername(username))
            throw new ValidationError("InvalidUsername", "Username",
                "Usernames should start with letters, only contain letters and numbers!");

        var existing = await UserHelper.GetUserAsync(connection,
            fld.NormalizedUsername == BaseUserRetrieveService.NormalizeUsername(username),
            cancellationToken).ConfigureAwait(false);

        if (existing != null && existingUserId != existing.UserId)
            throw new ValidationError("UniqueViolation", "Username",
                "A user with same name exists. Please choose another!");

        return username;
    }

    protected override async Task ValidateRequestAsync(CancellationToken cancellationToken = default)
    {
        await base.ValidateRequestAsync(cancellationToken).ConfigureAwait(false);

        if (IsUpdate)
        {
            environmentOptions.CheckPublicDemo(Row.UserId);
            ValidateSuperAdminAccount();

            if (Row.Username != Old.Username)
                Row.Username = await ValidateUsernameAsync(Connection, Row.Username!, Old.UserId!.Value,
                    Localizer, cancellationToken).ConfigureAwait(false);

            if (Row.DisplayName != Old.DisplayName)
                Row.DisplayName = UserHelper.ValidateDisplayName(Row.DisplayName!, Localizer);
        }

        if (IsCreate)
        {
            Row.Username = await ValidateUsernameAsync(Connection, Row.Username!, null,
                Localizer, cancellationToken).ConfigureAwait(false);
            Row.DisplayName = UserHelper.ValidateDisplayName(Row.DisplayName!, Localizer);
        }

        var fld = MyRow.Fields;
        if (IsCreate || (Row.IsAssigned(fld.Password) && !Row.Password.IsEmptyOrNull()))
        {
            if (Row.IsAssigned(fld.PasswordConfirm) && !Row.PasswordConfirm.IsEmptyOrNull() &&
                Row.Password != Row.PasswordConfirm)
                throw new ValidationError("PasswordConfirmMismatch", "PasswordConfirm",
                    ChangePasswordValidationTexts.PasswordConfirmMismatch.ToString(Localizer));

            passwordStrengthValidator.Validate(Row.Password!);
            password = Row.Password;

            // e.g. the one of a directory, which the next sign-in would bring back
            if (IsUpdate)
                passwordPolicies.ValidatePasswordChange(new UserDefinition
                {
                    UserId = Old!.UserId!.Value,
                    Username = Old.Username!,
                    DisplayName = Old.DisplayName!,
                    IsActive = Old.IsActive ?? 1,
                    Source = Row.IsAssigned(fld.Source) ? Row.Source : Old.Source
                }, nameof(MyRow.Password), Localizer);
        }

        ValidateSuperAdminUsername();
        ValidateAccountChanges();
    }

    /// <summary>
    /// Checks the changes that could give someone more rights or take over an account: the roles, which only someone who
    /// could grant all their permissions can give or take, and on an existing user, the password, username, email and status,
    /// which only someone who could grant all the permissions of the user can change, except on the own account.
    /// </summary>
    protected virtual void ValidateAccountChanges()
    {
        // the roles are not changed when they are null, see LinkingSetRelationBehavior
        if (Row.Roles != null)
        {
            var ur = UserRoleRow.Fields;
            var oldRoles = IsCreate ? [] : Connection.List<UserRoleRow>(q => q
                .Select(ur.RoleId)
                .Where(ur.UserId == Old!.UserId!.Value))
                .Select(x => x.RoleId!.Value).ToHashSet();
            grants.ValidateGrants(RolePermissionHelper.GetGrantedKeys(Connection,
                oldRoles.Except(Row.Roles).Concat(Row.Roles.Except(oldRoles))));
        }

        if (!IsUpdate)
            return;

        var fld = MyRow.Fields;
        if ((Row.IsAssigned(fld.Password) && !Row.Password.IsEmptyOrNull()) ||
            (Row.IsAssigned(fld.Username) && !string.Equals(Row.Username, Old!.Username, StringComparison.Ordinal)) ||
            (Row.IsAssigned(fld.Email) && !string.Equals(Row.Email, Old!.Email, StringComparison.OrdinalIgnoreCase)) ||
            (Row.IsAssigned(fld.IsActive) && Row.IsActive != Old!.IsActive))
        {
            grants.ValidateUser(new UserDefinition
            {
                UserId = Old!.UserId!.Value,
                Username = Old.Username!,
                DisplayName = Old.DisplayName!,
                IsActive = Old.IsActive ?? 1
            });
        }
    }

    /// <summary>
    /// Checks that only a super admin changes the account of a super admin, as whoever sets its password or email can sign in
    /// with every permission.
    /// </summary>
    protected virtual void ValidateSuperAdminAccount()
    {
        var options = permissionOptions?.Value ?? new();
        if (options.IsSuperAdmin(Old!.Username) && !options.IsSuperAdmin(User?.Identity?.Name))
            throw new ValidationError("PermissionGrantDenied", nameof(MyRow.Username), string.Format(CultureInfo.CurrentCulture,
                PermissionGrantTexts.UserSuperAdmin.ToString(Localizer), Old.Username));
    }

    /// <summary>
    /// Checks that only a super admin gives a user the username of a super admin, which the settings may have for a user
    /// who is not there, e.g. renamed or deleted, as whoever has it gets every permission.
    /// </summary>
    protected virtual void ValidateSuperAdminUsername()
    {
        if (IsUpdate && string.Equals(Row.Username, Old!.Username, StringComparison.Ordinal))
            return;

        var options = permissionOptions?.Value ?? new();
        if (options.IsSuperAdmin(Row.Username) && !options.IsSuperAdmin(User?.Identity?.Name))
            throw new ValidationError("PermissionGrantDenied", nameof(MyRow.Username), string.Format(CultureInfo.CurrentCulture,
                PermissionGrantTexts.SuperAdminUsername.ToString(Localizer), Row.Username));
    }

    protected override async Task SetInternalFieldsAsync(CancellationToken cancellationToken = default)
    {
        await base.SetInternalFieldsAsync(cancellationToken).ConfigureAwait(false);

        if (IsCreate)
        {
            Row.Source = "site";
            Row.IsActive = Row.IsActive ?? 1;
        }

        if (IsCreate || Row.Username != Old!.Username)
            Row.NormalizedUsername = BaseUserRetrieveService.NormalizeUsername(Row.Username!);

            if (IsCreate || Row.Email != Old!.Email)
                Row.NormalizedEmail = BaseUserRetrieveService.NormalizeEmail(Row.Email);

        if (IsCreate || !Row.Password.IsEmptyOrNull())
        {
            (Row.PasswordHash, Row.PasswordSalt) = passwordHash.Hash(password!);
        }
    }

    protected override async Task AfterSaveAsync(CancellationToken cancellationToken = default)
    {
        await base.AfterSaveAsync(cancellationToken).ConfigureAwait(false);

        Cache.InvalidateOnCommit(UnitOfWork, MyRow.Fields);
    }
}
