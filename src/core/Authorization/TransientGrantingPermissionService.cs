namespace Serenity.Web;

/// <summary>
/// Decorates an <see cref="IPermissionService"/> to support temporarily granting permissions.
/// </summary>
/// <remarks>
/// Register this decorator at application startup to enable temporary permission grants.
/// <code>
/// registrar.RegisterInstance&lt;IPermissionService&gt;(new TransientGrantingPermissionService(new MyPermissionService()))
/// </code>
/// </remarks>
/// <remarks>
/// Creates a new instance of the <see cref="TransientGrantingPermissionService"/> class wrapping the specified service.
/// </remarks>
/// <param name="permissionService">The underlying permission service to delegate to when no transient grant is active.</param>
/// <param name="requestContext">The accessor that provides per-request storage for the granting stack.</param>
public class TransientGrantingPermissionService(IPermissionService? permissionService = null, IHttpContextItemsAccessor? requestContext = null) : IPermissionService, ITransientGrantor
{
    // null for the sets that have all the permissions, which are never changed after they are added
    private readonly AmbientStack<HashSet<string>?> grants = new(requestContext, "GrantingStack");

    /// <summary>
    /// Determines whether the current user has the specified permission, taking transient grants into account.
    /// </summary>
    /// <param name="permission">The permission key to check.</param>
    /// <returns><c>true</c> if the permission is granted; otherwise <c>false</c>.</returns>
    public bool HasPermission(string permission)
    {
        if (string.IsNullOrEmpty(permission) ||
            string.Equals(permission, SpecialPermissionKeys.Deny, StringComparison.OrdinalIgnoreCase))
            return false;

        if (grants.TryPeek(out var granted) &&
            (granted is null || granted.Contains(permission)))
            return true;

        return permissionService != null && permissionService.HasPermission(permission);
    }

    /// <summary>
    /// Temporarily grants the specified permissions.
    /// </summary>
    /// <param name="permissions">The permission keys to grant.</param>
    /// <exception cref="ArgumentNullException"><paramref name="permissions"/> is <c>null</c> or empty.</exception>
    public void Grant(params string[] permissions)
    {
        if (permissions == null || permissions.Length == 0)
            throw new ArgumentNullException(nameof(permissions));

        grants.Push((hasTop, top) => !hasTop ? [.. permissions] :
            top is null ? null : [.. top, .. permissions]);
    }

    /// <summary>
    /// Temporarily grants all permissions.
    /// </summary>
    public void GrantAll()
    {
        grants.Push((HashSet<string>?)null);
    }

    /// <summary>
    /// Reverts the most recent <see cref="Grant"/> or <see cref="GrantAll"/> operation.
    /// </summary>
    /// <exception cref="InvalidOperationException">The granting stack is empty.</exception>
    public void UndoGrant()
    {
        if (!grants.TryPop())
            throw new InvalidOperationException("UndoGrant() is called while Granting stack is empty!");
    }

    /// <inheritdoc/>
    public bool IsAllGranted()
    {
        return grants.TryPeek(out var granted) && granted is null;
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetGranted()
    {
        return grants.TryPeek(out var granted) && granted is not null ? granted : [];
    }
}
