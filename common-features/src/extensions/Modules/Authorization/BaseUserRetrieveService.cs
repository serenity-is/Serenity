namespace Serenity.Extensions;

/// <summary>
/// Base user retrieve service that provides common functionality for user retrieve services.
/// </summary>
/// <param name="cache">Cache</param>
public abstract class BaseUserRetrieveService(ITwoLevelCache cache) : IUserRetrieveService, IRemoveCachedUser, IRemoveAll
{
    /// <summary>
    /// The longest user ID or username that is looked up when the size of the column is not known.
    /// </summary>
    protected const int DefaultMaxKeyLength = 256;

    private readonly ITwoLevelCache cache = cache ?? throw new ArgumentNullException(nameof(cache));

    /// <summary>
    /// Gets the normalized form of the specified username, which allows looking it up and comparing
    /// it case insensitively, without depending on the collation of the database. This is the value
    /// to store in the field provided by <see cref="INormalizedUsernameRow"/>.
    /// </summary>
    /// <remarks>
    /// ToUpperInvariant leaves the Turkish dotless ı and dotted İ as they are, so they are
    /// folded to I first. A migration that fills in the normalized values of existing users
    /// with SQL should apply the same rule.
    /// </remarks>
    /// <param name="username">The username.</param>
    /// <returns>The normalized username.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="username"/> is null.</exception>
    public static string NormalizeUsername(string username)
    {
        ArgumentNullException.ThrowIfNull(username);

        return username.Normalize()
            .Replace('ı', 'I')
            .Replace('İ', 'I')
            .ToUpperInvariant();
    }

    /// <summary>
    /// Gets the normalized form of the specified email, using the same rule as
    /// <see cref="NormalizeUsername"/>. This is the value to store in the field
    /// provided by <see cref="INormalizedEmailRow"/>.
    /// </summary>
    /// <param name="email">The email.</param>
    /// <returns>The normalized email, or null if <paramref name="email"/> is null.</returns>
    [return: System.Diagnostics.CodeAnalysis.NotNullIfNotNull(nameof(email))]
    public static string? NormalizeEmail(string? email)
    {
        return email is null ? null : NormalizeUsername(email);
    }

    /// <inheritdoc/>
    public virtual IUserDefinition? ById(string id)
    {
        if (!IsValidUserId(id))
            return null;

        return GetCachedById(id);
    }

    /// <inheritdoc/>
    public virtual IUserDefinition? ByUsername(string username)
    {
        if (!IsValidUsername(username))
            return null;

        return GetCachedByUsername(username);
    }

    /// <summary>
    /// Gets the cache duration for user retrieval. Default is zero, meaning it will be 
    /// cached indefinitely unless expired by using the cache group key.
    /// </summary>
    protected virtual TimeSpan GetCacheDuration() => TimeSpan.Zero;

    /// <summary>
    /// Gets how long it is remembered that there is no user with an ID or a username. It is short by default, as anyone
    /// can try to log in with any number of usernames, and each of them would otherwise stay in the memory.
    /// </summary>
    protected virtual TimeSpan GetMissingUserCacheDuration() => TimeSpan.FromMinutes(1);

    /// <summary>
    /// Gets the cache group key for user retrieval.
    /// </summary>
    protected abstract string GetCacheGroupKey();

    /// <summary>
    /// Gets the cache key for the specified user ID.
    /// </summary>
    /// <param name="id">User ID</param>
    protected virtual string GetIdCacheKey(string id) => "UserByID_" + id;

    /// <summary>
    /// Gets the cache key for the specified username.
    /// </summary>
    /// <param name="username">Username</param>
    protected virtual string GetUsernameCacheKey(string username) => "UserByName_" + username?.ToLowerInvariant();

    /// <summary>
    /// Gets the cached user by the specified ID.
    /// </summary>
    /// <param name="id">User ID</param>
    protected virtual IUserDefinition? GetCachedById(string id)
    {
        return GetCached(GetIdCacheKey(id), () => LoadById(id));
    }

    /// <summary>
    /// Gets the cached user by the specified username.
    /// </summary>
    /// <param name="username">Username</param>
    protected virtual IUserDefinition? GetCachedByUsername(string username)
    {
        return GetCached(GetUsernameCacheKey(username), () => LoadByUsername(username));
    }

    private IUserDefinition? GetCached(string cacheKey, Func<IUserDefinition?> loader)
    {
        var missing = false;
        var user = cache.GetLocalStoreOnly(cacheKey, GetCacheDuration(), GetCacheGroupKey(), () =>
        {
            var loaded = loader();
            missing = loaded is null;
            return loaded;
        });

        if (missing)
        {
            // add the same entries again, so that they expire
            var generationKey = cacheKey + TwoLevelCache.GenerationSuffix;
            if (cache.Memory.TryGetValue(generationKey, out object? generation) && generation is not null)
            {
                var duration = GetMissingUserCacheDuration();
                cache.Memory.Add<object>(cacheKey, DBNull.Value, duration);
                cache.Memory.Add(generationKey, generation, duration);
            }
        }

        return user;
    }

    /// <summary>
    /// Checks if the specified user ID is valid. By default, it checks if it is not null or empty, and not longer
    /// than <see cref="DefaultMaxKeyLength"/>.
    /// </summary>
    /// <param name="userId">User ID</param>
    protected virtual bool IsValidUserId(string? userId) =>
        !string.IsNullOrEmpty(userId) && userId.Length <= DefaultMaxKeyLength;

    /// <summary>
    /// Checks if the specified username is valid. By default, it checks if it is not null or empty, and not longer
    /// than <see cref="DefaultMaxKeyLength"/>.
    /// </summary>
    /// <param name="username">Username</param>
    protected virtual bool IsValidUsername(string? username) =>
        !string.IsNullOrEmpty(username) && username.Length <= DefaultMaxKeyLength;

    /// <summary>
    /// Loads the user by the specified ID from database.
    /// </summary>
    /// <param name="id">User ID</param>
    protected abstract IUserDefinition? LoadById(string id);

    /// <summary>
    /// Loads the user by the specified username from database
    /// </summary>
    /// <param name="username">Username</param>
    protected abstract IUserDefinition? LoadByUsername(string username);

    /// <inheritdoc/>
    public virtual void RemoveAll()
    {
        cache.ExpireGroupItems(GetCacheGroupKey());
    }

    /// <inheritdoc/>
    public virtual void RemoveCachedUser(string? userId, string? username)
    {
        if (IsValidUserId(userId))
            cache.Remove(GetIdCacheKey(userId!));

        if (IsValidUsername(username))
            cache.Remove(GetUsernameCacheKey(username!));
    }
}