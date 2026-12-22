using Microsoft.AspNetCore.Http;
using Serene.Administration;

namespace Serene.AppServices;

public class UserPasswordValidator(ITwoLevelCache cache, ISqlConnections sqlConnections, IUserRetrieveService userRetriever,
    IPasswordHashService passwordHash,
    ILogger<UserPasswordValidator>? log = null, IDirectoryService? directoryService = null,
    IOptions<PermissionServiceOptions>? permissionOptions = null, IHttpContextAccessor? httpContextAccessor = null) : IUserPasswordValidator
{
    protected readonly ITwoLevelCache cache = cache ?? throw new ArgumentNullException(nameof(cache));
    protected readonly ISqlConnections sqlConnections = sqlConnections ?? throw new ArgumentNullException(nameof(sqlConnections));
    protected readonly IUserRetrieveService userRetriever = userRetriever ?? throw new ArgumentNullException(nameof(userRetriever));
    protected readonly IPasswordHashService passwordHash = passwordHash ?? throw new ArgumentNullException(nameof(passwordHash));
    protected readonly IDirectoryService? directoryService = directoryService;
    protected readonly ILogger<UserPasswordValidator>? Log = log;

    public PasswordValidationResult Validate(ref string? username, string? password)
    {
        if (string.IsNullOrWhiteSpace(username))
            return PasswordValidationResult.EmptyUsername;

        if (string.IsNullOrEmpty(password))
            return PasswordValidationResult.EmptyPassword;

        username = username.TrimToEmpty();

        // no user can have it, and it would stay in the cache as the key of the throttler
        if (username.Length > UserRow.Fields.Username.Size)
            return PasswordValidationResult.Invalid;

        if (userRetriever.ByUsername(username) is UserDefinition user)
            return ValidateExistingUser(ref username, password, user);

        return ValidateFirstTimeUser(ref username, password);
    }

    // prevents more than 50 wrong passwords in 30 minutes for a user from the same address, and more than 500 from all of them
    private PasswordAttemptThrottler CreateThrottler(string username) =>
        new(cache.Memory, username, httpContextAccessor?.HttpContext?.Connection.RemoteIpAddress);

    private PasswordValidationResult ValidateExistingUser(ref string? username, string password, UserDefinition user)
    {
        username = user.Username;

        var throttler = CreateThrottler(username!);
        if (!throttler.Check())
            return PasswordValidationResult.Throttle;

        bool validatePassword()
        {
            var verification = passwordHash.Verify(password, user.PasswordHash, user.PasswordSalt);
            if (verification == PasswordVerification.SuccessRehashNeeded)
                RenewHash(user, password);
            return verification != PasswordVerification.Failed;
        }

        if (user.IsActive != 1)
        {
            Log?.LogError("Inactive user login attempt: {username}", username);
            // only someone who knows the password can see that there is such a user, who isn't active
            return validatePassword() ? PasswordValidationResult.InactiveUser : PasswordValidationResult.Invalid;
        }

        if (user.Source == "site" || user.Source == "sign" || directoryService == null)
        {
            if (validatePassword())
            {
                throttler.Reset();
                return PasswordValidationResult.Valid;
            }

            return PasswordValidationResult.Invalid;
        }

        if (user.Source != "ldap")
        {
            // takes as long as for the others, so the time doesn't tell that there is such a user
            passwordHash.Verify(password, null, null);
            return PasswordValidationResult.UnknownSource;
        }

        if (!string.IsNullOrEmpty(user.PasswordHash) &&
            user.LastDirectoryUpdate != null &&
            user.LastDirectoryUpdate.Value.AddHours(1) >= DateTime.Now)
        {
            if (validatePassword())
            {
                throttler.Reset();
                return PasswordValidationResult.Valid;
            }

            return PasswordValidationResult.Invalid;
        }

        DirectoryEntry entry;
        try
        {
            entry = directoryService.Validate(username, password);
            if (entry == null)
                return PasswordValidationResult.Invalid;

            throttler.Reset();
        }
        catch (Exception ex)
        {
            Log?.LogError(ex, "Error on directory access");

            // couldn't access directory. allow user to login with cached password
            if (!string.IsNullOrWhiteSpace(user.PasswordHash))
            {
                if (validatePassword())
                {
                    throttler.Reset();
                    return PasswordValidationResult.Valid;
                }

                return PasswordValidationResult.Invalid;
            }

            throw;
        }

        try
        {
            var (hash, salt) = passwordHash.Hash(password);
            var displayName = entry.FirstName + " " + entry.LastName;
            var email = entry.Email.TrimToNull() ?? user.Email ?? (username + "@yourdefaultdomain.com");

            using var connection = sqlConnections.NewFor<UserRow>();
            using var uow = new UnitOfWork(connection);
            var fld = UserRow.Fields;
            new SqlUpdate(fld.TableName)
                .Set(fld.DisplayName, displayName)
                .Set(fld.PasswordHash, hash)
                .Set(fld.PasswordSalt, salt)
                .Set(fld.Email, email)
                .Set(fld.NormalizedEmail, BaseUserRetrieveService.NormalizeEmail(email))
                .Set(fld.LastDirectoryUpdate, DateTime.Now)
                .WhereEqual(fld.UserId, user.UserId)
                .Execute(connection, ExpectedRows.One);

            uow.Commit();

            userRetriever.RemoveCachedUser(user, cache);

            return PasswordValidationResult.Valid;
        }
        catch (Exception ex)
        {
            Log?.LogError(ex, "Error while updating directory user");
            return PasswordValidationResult.Valid;
        }
    }

    /// <summary>
    /// Saves a new hash for the right password of a user, whose hash is one of an earlier version, or has fewer rounds than
    /// the settings. It is not a change of the password, so nobody is told about it.
    /// </summary>
    private void RenewHash(UserDefinition user, string password)
    {
        try
        {
            var (hash, salt) = passwordHash.Hash(password);
            var fld = UserRow.Fields;
            using var connection = sqlConnections.NewFor<UserRow>();
            // not when the password is changed at the same time
            new SqlUpdate(fld.TableName)
                .Set(fld.PasswordHash, hash)
                .Set(fld.PasswordSalt, salt)
                .WhereEqual(fld.UserId, user.UserId)
                .WhereEqual(fld.PasswordHash, user.PasswordHash)
                .Execute(connection, ExpectedRows.ZeroOrOne);

            userRetriever.RemoveCachedUser(user, cache);
        }
        catch (Exception ex)
        {
            // the password is right, and the hash can be renewed at the next sign-in
            Log?.LogError(ex, "Error while renewing the password hash of a user");
        }
    }

    private PasswordValidationResult ValidateFirstTimeUser(ref string? username, string password)
    {
        var throttler = CreateThrottler(username!);
        if (!throttler.Check())
            return PasswordValidationResult.Throttle;

        if (directoryService == null)
        {
            // takes as long as for a user, so the time doesn't tell that there is no such one
            passwordHash.Verify(password, null, null);
            return PasswordValidationResult.Invalid;
        }

        DirectoryEntry entry;
        try
        {
            entry = directoryService.Validate(username, password);
            if (entry == null)
                return PasswordValidationResult.Invalid;

            throttler.Reset();
        }
        catch (Exception ex)
        {
            Log?.LogError(ex, "Error on directory first time authentication");
            return PasswordValidationResult.DirectoryError;
        }

        try
        {
            var (hash, salt) = passwordHash.Hash(password);
            var displayName = entry.FirstName + " " + entry.LastName;
            var email = entry.Email.TrimToNull() ?? (username + "@yourdefaultdomain.com");
            username = entry.Username.TrimToNull() ?? username;

            // the default one is a name that a directory may have for someone else, unlike the ones in the settings
            var superAdmins = permissionOptions?.Value ?? new();
            if (superAdmins.SuperAdmins is null && superAdmins.IsSuperAdmin(username))
            {
                Log?.LogError("Directory user {username} has the username of the default super admin, so it is not imported. " +
                    "If it should be a super admin, set PermissionService:SuperAdmins in the settings.", username);
                return PasswordValidationResult.Invalid;
            }

            using var connection = sqlConnections.NewFor<UserRow>();
            using var uow = new UnitOfWork(connection);
            var userId = (int)connection.InsertAndGetID(new UserRow
            {
                Username = username,
                NormalizedUsername = BaseUserRetrieveService.NormalizeUsername(username!),
                Source = "ldap",
                DisplayName = displayName,
                Email = email,
                NormalizedEmail = BaseUserRetrieveService.NormalizeEmail(email),
                PasswordHash = hash,
                PasswordSalt = salt,
                IsActive = 1,
                InsertDate = DateTime.Now,
                InsertUserId = 1,
                LastDirectoryUpdate = DateTime.Now
            })!.Value;

            uow.Commit();

            userRetriever.RemoveCachedUser(userId.ToInvariant(), username, cache);

            return PasswordValidationResult.Valid;
        }
        catch (Exception ex)
        {
            Log?.LogError(ex, "Error while importing directory user");
            return PasswordValidationResult.DirectoryError;
        }
    }
}