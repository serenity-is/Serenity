
namespace Serenity.Abstractions;

/// <summary>
/// Defines a permission service that supports temporarily granting permissions.
/// </summary>
/// <remarks>
/// A grant applies to the current request. Without a request, it applies to the current asynchronous flow and to the
/// tasks that are started in it, but not to the ones that run at the same time, so undo a grant in the method that
/// made it: a grant or an undo in an async method that is awaited doesn't apply to its caller.
/// </remarks>
public interface ITransientGrantor
{
    /// <summary>
    /// Temporarily grants the specified permissions.
    /// </summary>
    /// <param name="permissions">The permission keys to grant.</param>
    void Grant(params string[] permissions);

    /// <summary>
    /// Temporarily grants all permissions.
    /// </summary>
    void GrantAll();

    /// <summary>
    /// Reverts the most recent <see cref="Grant"/> or <see cref="GrantAll"/> operation.
    /// </summary>
    void UndoGrant();

    /// <summary>
    /// Determines whether all permissions are currently granted via <see cref="GrantAll"/>.
    /// </summary>
    /// <returns><c>true</c> if all permissions are granted; otherwise <c>false</c>.</returns>
    bool IsAllGranted();

    /// <summary>
    /// Gets the permissions that were granted via <see cref="Grant"/>.
    /// </summary>
    /// <returns>An enumerable of granted permission keys.</returns>
    IEnumerable<string> GetGranted();
}