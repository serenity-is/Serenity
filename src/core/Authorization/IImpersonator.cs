namespace Serenity.Abstractions;

/// <summary>
/// Defines a service that supports temporary user impersonation.
/// </summary>
/// <remarks>
/// It applies to the current request. Without a request, it applies to the current asynchronous flow and to the tasks
/// that are started in it, but not to the ones that run at the same time, so undo it in the method that started it: a
/// call in an async method that is awaited doesn't apply to its caller.
/// </remarks>
public interface IImpersonator
{
    /// <summary>
    /// Temporarily impersonates the specified user.
    /// </summary>
    /// <param name="user">The principal to impersonate.</param>
    void Impersonate(ClaimsPrincipal user);

    /// <summary>
    /// Ends the most recent impersonation and restores the previous principal.
    /// </summary>
    void UndoImpersonate();
}