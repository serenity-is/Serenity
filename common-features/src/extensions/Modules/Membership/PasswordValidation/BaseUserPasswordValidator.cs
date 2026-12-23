using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using System.Data;

namespace Serenity.Extensions;

/// <summary>
/// Base user password validator. It limits the wrong passwords, renews the hashes of earlier versions, and can also ask a
/// directory, e.g. LDAP, whose users are added to the application when they sign in for the first time.
/// </summary>
/// <remarks>
/// The <see cref="IUserRetrieveService"/> must return users that implement <see cref="IPasswordUserDefinition"/>. The username
/// is the name field of the row. To use a directory, override <see cref="HasDirectory"/> and <see cref="ValidateInDirectory"/>,
/// and implement <see cref="IDirectoryUserRow"/> in the row.
/// </remarks>
/// <typeparam name="TUserRow">User row type</typeparam>
/// <param name="cache">Cache</param>
/// <param name="sqlConnections">SQL connections</param>
/// <param name="userRetriever">User retrieve service</param>
/// <param name="passwordHash">Password hash service</param>
/// <param name="log">Logger</param>
/// <param name="permissionOptions">The permission options, with the super admins</param>
/// <param name="userEntityOptions">The user options, with the user that the users of the directory are inserted by</param>
/// <param name="httpContextAccessor">HTTP context accessor, for the address of the client. Without it, the attempts are
/// counted as if they are all from the same address.</param>
public abstract class BaseUserPasswordValidator<TUserRow>(
    ITwoLevelCache cache,
    ISqlConnections sqlConnections,
    IUserRetrieveService userRetriever,
    IPasswordHashService passwordHash,
    ILogger? log = null,
    IOptions<PermissionServiceOptions>? permissionOptions = null,
    IOptions<UserEntityOptions>? userEntityOptions = null,
    IHttpContextAccessor? httpContextAccessor = null) : IUserPasswordValidator
    where TUserRow : class, IRow, IIdRow, INameRow, IPasswordRow, new()
{
    /// <summary>Gets the cache.</summary>
    protected ITwoLevelCache Cache { get; } = cache ?? throw new ArgumentNullException(nameof(cache));

    /// <summary>Gets the SQL connections.</summary>
    protected ISqlConnections SqlConnections { get; } = sqlConnections ?? throw new ArgumentNullException(nameof(sqlConnections));

    /// <summary>Gets the user retrieve service.</summary>
    protected IUserRetrieveService UserRetriever { get; } = userRetriever ?? throw new ArgumentNullException(nameof(userRetriever));

    /// <summary>Gets the password hash service.</summary>
    protected IPasswordHashService PasswordHash { get; } = passwordHash ?? throw new ArgumentNullException(nameof(passwordHash));

    /// <summary>Gets the logger.</summary>
    protected ILogger? Log { get; } = log;

    /// <inheritdoc/>
    public virtual PasswordValidationResult Validate(ref string? username, string? password)
    {
        if (string.IsNullOrWhiteSpace(username))
            return PasswordValidationResult.EmptyUsername;

        if (string.IsNullOrEmpty(password))
            return PasswordValidationResult.EmptyPassword;

        username = username.TrimToEmpty();

        // no user can have it, and it would stay in the cache as the key of the throttler
        if (GetNameField(new TUserRow()) is { Size: > 0 } nameField && username.Length > nameField.Size)
            return PasswordValidationResult.Invalid;

        return UserRetriever.ByUsername(username) switch
        {
            null => ValidateFirstTimeUser(ref username, password),
            IPasswordUserDefinition user => ValidateExistingUser(ref username, password, user),
            var user => throw new InvalidOperationException($"{user.GetType().FullName} should implement {nameof(IPasswordUserDefinition)}, " +
                "as the password is checked with its properties.")
        };
    }

    /// <summary>
    /// Creates the throttler that limits the wrong passwords. By default, there can be 50 in 30 minutes for a user from the
    /// same address, and 500 from all of them.
    /// </summary>
    /// <param name="username">The username</param>
    protected virtual PasswordAttemptThrottler CreateThrottler(string username) =>
        new(Cache.Memory, username, httpContextAccessor?.HttpContext?.Connection.RemoteIpAddress);

    /// <summary>
    /// Gets whether there is a directory. Without one, the copy of a password is the password. Default is false.
    /// </summary>
    protected virtual bool HasDirectory => false;

    /// <summary>
    /// Checks a password in the directory. It is only called when there is one, see <see cref="HasDirectory"/>. An
    /// exception means that the directory can't be reached.
    /// </summary>
    /// <param name="username">The username</param>
    /// <param name="password">The password</param>
    /// <returns>The user, or null if there is no such user or the password is wrong.</returns>
    protected virtual DirectoryUserInfo? ValidateInDirectory(string username, string password) => null;

    /// <summary>
    /// Gets how long the copy of a password is used without asking the directory again. Default is an hour.
    /// </summary>
    protected virtual TimeSpan GetDirectoryPasswordDuration() => TimeSpan.FromHours(1);

    /// <summary>
    /// Gets the email address for a user of the directory that has none there. Default is null.
    /// </summary>
    /// <param name="username">The username</param>
    protected virtual string? GetDefaultEmail(string username) => null;

    /// <summary>
    /// Validates the password of a user that the application knows.
    /// </summary>
    /// <param name="username">The username, which is replaced with the one of the user</param>
    /// <param name="password">The password</param>
    /// <param name="user">The user</param>
    protected virtual PasswordValidationResult ValidateExistingUser(ref string username, string password, IPasswordUserDefinition user)
    {
        ArgumentNullException.ThrowIfNull(user);

        username = user.Username;

        var throttler = CreateThrottler(username);
        if (!throttler.Check())
            return PasswordValidationResult.Throttle;

        bool validatePassword()
        {
            var verification = PasswordHash.Verify(password, user.PasswordHash, user.PasswordSalt);
            if (verification == PasswordVerification.SuccessRehashNeeded)
                RenewHash(user, password);
            return verification != PasswordVerification.Failed;
        }

        PasswordValidationResult validateHere()
        {
            if (!validatePassword())
                return PasswordValidationResult.Invalid;

            throttler.Reset();
            return PasswordValidationResult.Valid;
        }

        if (user.IsActive != 1)
        {
            Log?.LogError("Inactive user login attempt: {username}", username);
            // only someone who knows the password can see that there is such a user, who isn't active
            return validatePassword() ? PasswordValidationResult.InactiveUser : PasswordValidationResult.Invalid;
        }

        if (user.Source is UserSources.Site or UserSources.SignUp || !HasDirectory)
            return validateHere();

        if (user.Source != UserSources.Directory)
        {
            // takes as long as for the others, so the time doesn't tell that there is such a user
            PasswordHash.Verify(password, null, null);
            return PasswordValidationResult.UnknownSource;
        }

        if (!string.IsNullOrEmpty(user.PasswordHash) &&
            user.LastDirectoryUpdate is { } lastUpdate &&
            lastUpdate.Add(GetDirectoryPasswordDuration()) >= DateTime.Now)
            return validateHere();

        DirectoryUserInfo? entry;
        try
        {
            entry = ValidateInDirectory(username, password);
        }
        catch (Exception ex)
        {
            Log?.LogError(ex, "Error on directory access");

            // couldn't access directory. allow user to login with cached password
            if (!string.IsNullOrWhiteSpace(user.PasswordHash))
                return validateHere();

            throw;
        }

        if (entry == null)
            return PasswordValidationResult.Invalid;

        throttler.Reset();

        try
        {
            UpdateDirectoryUser(user, entry, password);
        }
        catch (Exception ex)
        {
            // the directory accepted the password, and the user can be updated at the next sign-in
            Log?.LogError(ex, "Error while updating directory user");
        }

        return PasswordValidationResult.Valid;
    }

    /// <summary>
    /// Validates the password of a user that the application doesn't know, who can only be in the directory.
    /// </summary>
    /// <param name="username">The username, which is replaced with the one of the directory</param>
    /// <param name="password">The password</param>
    protected virtual PasswordValidationResult ValidateFirstTimeUser(ref string username, string password)
    {
        var throttler = CreateThrottler(username);
        if (!throttler.Check())
            return PasswordValidationResult.Throttle;

        if (!HasDirectory)
        {
            // takes as long as for a user, so the time doesn't tell that there is no such one
            PasswordHash.Verify(password, null, null);
            return PasswordValidationResult.Invalid;
        }

        DirectoryUserInfo? entry;
        try
        {
            entry = ValidateInDirectory(username, password);
        }
        catch (Exception ex)
        {
            Log?.LogError(ex, "Error on directory first time authentication");
            return PasswordValidationResult.DirectoryError;
        }

        if (entry == null)
            return PasswordValidationResult.Invalid;

        throttler.Reset();

        username = entry.Username.TrimToNull() ?? username;

        // the default one is a name that a directory may have for someone else, unlike the ones in the settings
        var superAdmins = permissionOptions?.Value ?? new();
        if (superAdmins.SuperAdmins is null && superAdmins.IsSuperAdmin(username))
        {
            Log?.LogError("Directory user {username} has the username of the default super admin, so it is not imported. " +
                "If it should be a super admin, set PermissionService:SuperAdmins in the settings.", username);
            return PasswordValidationResult.Invalid;
        }

        try
        {
            ImportDirectoryUser(username, entry, password);
            return PasswordValidationResult.Valid;
        }
        catch (Exception ex)
        {
            Log?.LogError(ex, "Error while importing directory user");
            return PasswordValidationResult.DirectoryError;
        }
    }

    /// <summary>
    /// Saves a new hash for the right password of a user, whose hash is one of an earlier version, or has fewer rounds than
    /// the settings. It is not a change of the password, so nobody is told about it.
    /// </summary>
    /// <param name="user">The user</param>
    /// <param name="password">The password</param>
    protected virtual void RenewHash(IPasswordUserDefinition user, string password)
    {
        ArgumentNullException.ThrowIfNull(user);

        try
        {
            var (hash, salt) = PasswordHash.Hash(password);
            var row = new TUserRow();
            using var connection = SqlConnections.NewFor<TUserRow>();
            // not when the password is changed at the same time
            new SqlUpdate(row.Table)
                .Set(row.PasswordHashField, hash)
                .Set(row.PasswordSaltField, salt)
                .WhereEqual(row.GetIdField(), GetIdValue(row, user))
                .WhereEqual(row.PasswordHashField, user.PasswordHash)
                .Execute(connection, ExpectedRows.ZeroOrOne);

            UserRetriever.RemoveCachedUser(user, Cache);
        }
        catch (Exception ex)
        {
            // the password is right, and the hash can be renewed at the next sign-in
            Log?.LogError(ex, "Error while renewing the password hash of a user");
        }
    }

    /// <summary>
    /// Updates a user, and the copy of the password, from the directory.
    /// </summary>
    /// <param name="user">The user</param>
    /// <param name="entry">The user in the directory</param>
    /// <param name="password">The password</param>
    protected virtual void UpdateDirectoryUser(IPasswordUserDefinition user, DirectoryUserInfo entry, string password)
    {
        ArgumentNullException.ThrowIfNull(user);
        ArgumentNullException.ThrowIfNull(entry);

        var row = new TUserRow();
        SetDirectoryFields(row, entry, password, entry.Email.TrimToNull() ?? user.Email ?? GetDefaultEmail(user.Username));

        using var connection = SqlConnections.NewFor<TUserRow>();
        new SqlUpdate(row.Table)
            .Set(row)
            .WhereEqual(row.GetIdField(), GetIdValue(row, user))
            .Execute(connection, ExpectedRows.One);

        UserRetriever.RemoveCachedUser(user, Cache);
    }

    /// <summary>
    /// Adds a user of the directory who signs in for the first time.
    /// </summary>
    /// <param name="username">The username</param>
    /// <param name="entry">The user in the directory</param>
    /// <param name="password">The password</param>
    protected virtual void ImportDirectoryUser(string username, DirectoryUserInfo entry, string password)
    {
        ArgumentNullException.ThrowIfNull(entry);

        var row = new TUserRow();
        SetDirectoryFields(row, entry, password, entry.Email.TrimToNull() ?? GetDefaultEmail(username));

        GetNameField(row).AsObject(row, username);
        ToDirectoryRow(row).SourceField[row] = UserSources.Directory;

        if (row is INormalizedUsernameRow normalizedUsername)
            normalizedUsername.NormalizedUsernameField[row] = BaseUserRetrieveService.NormalizeUsername(username);

        if (row is IIsActiveRow isActive)
            isActive.IsActiveField[row] = 1;

        if (row is IInsertDateRow insertDate)
            insertDate.InsertDateField[row] = DateTime.Now;

        if (row is IInsertUserIdRow insertUserId && GetInsertUserId() is { } systemUserId)
            insertUserId.InsertUserIdField.AsObject(row, insertUserId.InsertUserIdField.ConvertValue(systemUserId, CultureInfo.InvariantCulture));

        using var connection = SqlConnections.NewFor<TUserRow>();
        var userId = InsertUser(connection, row);
        UserRetriever.RemoveCachedUser(userId, username, Cache);
    }

    /// <summary>
    /// Inserts a user. An ID that isn't an identity column is a new one if it is a <see cref="Guid"/>. Override it to give
    /// another type of ID.
    /// </summary>
    /// <param name="connection">The connection</param>
    /// <param name="row">The user</param>
    /// <returns>The ID of the user.</returns>
    protected virtual string? InsertUser(IDbConnection connection, TUserRow row)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ArgumentNullException.ThrowIfNull(row);

        var idField = row.GetIdField();
        if (idField.Flags.HasFlag(FieldFlags.AutoIncrement))
            return Convert.ToString(connection.InsertAndGetID(row), CultureInfo.InvariantCulture);

        if (idField is GuidField guidField && guidField[row] is null)
            guidField[row] = Guid.NewGuid();

        connection.Insert(row);
        return Convert.ToString(idField.AsObject(row), CultureInfo.InvariantCulture);
    }

    private void SetDirectoryFields(TUserRow row, DirectoryUserInfo entry, string password, string? email)
    {
        var (hash, salt) = PasswordHash.Hash(password);
        row.PasswordHashField[row] = hash;
        row.PasswordSaltField[row] = salt;
        ToDirectoryRow(row).LastDirectoryUpdateField[row] = DateTime.Now;

        if (row is IDisplayNameRow displayName)
            displayName.DisplayNameField[row] = entry.FirstName + " " + entry.LastName;

        if (row is IEmailRow emailRow)
            emailRow.EmailField[row] = email;

        if (row is INormalizedEmailRow normalizedEmail)
            normalizedEmail.NormalizedEmailField[row] = BaseUserRetrieveService.NormalizeEmail(email);
    }

    // the default is only known for the types that an identity column can have
    private object? GetInsertUserId() => userEntityOptions?.Value.SystemUserId ??
        (new TUserRow().GetIdField() is Int32Field or Int64Field ? 1 : null);

    private static object? GetIdValue(TUserRow row, IPasswordUserDefinition user) =>
        row.GetIdField().ConvertValue(user.Id, CultureInfo.InvariantCulture);

    private static Field GetNameField(TUserRow row) => row.NameField ??
        throw new InvalidOperationException($"The row type {typeof(TUserRow).FullName} does not have a name property for its username.");

    private static IDirectoryUserRow ToDirectoryRow(TUserRow row) => row as IDirectoryUserRow ??
        throw new InvalidOperationException($"The row type {typeof(TUserRow).FullName} should implement {nameof(IDirectoryUserRow)} for the users of a directory.");
}
