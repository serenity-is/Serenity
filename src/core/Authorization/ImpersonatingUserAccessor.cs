namespace Serenity.Web;

/// <summary>
/// Wraps an <see cref="IUserAccessor"/> and adds support for temporary user impersonation.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="ImpersonatingUserAccessor"/> class
/// that wraps the specified user accessor and adds impersonation support.
/// </remarks>
/// <param name="userContext">The underlying user accessor to delegate to when no impersonation is active.</param>
/// <param name="itemsAccessor">The accessor that provides the per-request item dictionary used to store the impersonation stack.</param>
public class ImpersonatingUserAccessor(IUserAccessor userContext, IHttpContextItemsAccessor itemsAccessor) : IUserAccessor, IImpersonator
{
    private readonly IUserAccessor userContext = userContext ?? throw new ArgumentNullException(nameof(userContext));
    private readonly AmbientStack<ClaimsPrincipal> impersonated = new(itemsAccessor, "ImpersonationStack");

    /// <summary>
    /// Gets the current user principal, returning the top of the impersonation stack when impersonation is active.
    /// </summary>
    public ClaimsPrincipal? User => impersonated.TryPeek(out var user) ? user : userContext.User;

    /// <summary>
    /// Pushes the specified principal onto the impersonation stack.
    /// </summary>
    /// <param name="user">The principal to impersonate.</param>
    /// <exception cref="ArgumentNullException"><paramref name="user"/> is <c>null</c>.</exception>
    public void Impersonate(ClaimsPrincipal user)
    {
        if (user == null)
            throw new ArgumentNullException(nameof(user));

        impersonated.Push(user);
    }

    /// <summary>
    /// Pops the most recent impersonation from the stack.
    /// </summary>
    /// <exception cref="InvalidOperationException">The impersonation stack is empty.</exception>
    public void UndoImpersonate()
    {
        if (!impersonated.TryPop())
            throw new InvalidOperationException("UndoImpersonate() is called while impersonation stack is empty!");
    }
}
