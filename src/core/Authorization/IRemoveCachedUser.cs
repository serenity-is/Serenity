
namespace Serenity.Abstractions;

/// <summary>
/// Removes a cached user entry by identifier or username.
/// </summary>
/// <remarks>Users are cached in the memory of each server, and this is only for the current one. After a change that the
/// others should see too, e.g. of the ways a user signs in, expire the cache group of the user table.</remarks>
public interface IRemoveCachedUser
{
    /// <summary>
    /// Removes the cached user with the specified identifier and/or username.
    /// </summary>
    /// <param name="userId">The user identifier, or <c>null</c> to skip removal by identifier.</param>
    /// <param name="username">The username, or <c>null</c> to skip removal by username.</param>
    void RemoveCachedUser(string? userId, string? username);
}
