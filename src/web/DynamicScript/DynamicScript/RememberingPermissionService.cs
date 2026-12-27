namespace Serenity.Web;

/// <summary>
/// Asks another service for each permission once. It is only for a single operation of a request, as
/// the permissions may change after.
/// </summary>
internal sealed class RememberingPermissionService(IPermissionService permissions) : IPermissionService
{
    private readonly Dictionary<string, bool> answers = new(StringComparer.Ordinal);

    /// <inheritdoc/>
    public bool HasPermission(string permission)
    {
        // the service decides what to do for these
        if (string.IsNullOrEmpty(permission))
            return permissions.HasPermission(permission);

        if (!answers.TryGetValue(permission, out var answer))
            answers[permission] = answer = permissions.HasPermission(permission);

        return answer;
    }
}
