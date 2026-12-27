namespace Serene.Administration;

/// <summary>
/// Reads the permissions of roles, to check that an administrator could grant all of them before adding someone to the
/// roles or removing someone from them.
/// </summary>
public static class RolePermissionHelper
{
    /// <summary>
    /// Gets the permission key that the members of a role have, e.g. "Role:Board".
    /// </summary>
    /// <param name="roleName">The name of the role.</param>
    public static string GetRolePermissionKey(string? roleName) => PermissionGrantOptions.RoleKeyPrefix + roleName;

    /// <summary>
    /// Gets what the members of any of the roles get: the permission keys granted to the roles, and the ones of the roles
    /// themselves, e.g. "Role:Board". Who gives or takes a role must be able to grant all of them.
    /// </summary>
    /// <param name="connection">The connection.</param>
    /// <param name="roleIds">The IDs of the roles.</param>
    /// <returns>The permission keys, without duplicates.</returns>
    public static List<string> GetGrantedKeys(IDbConnection connection, IEnumerable<int> roleIds)
    {
        ArgumentNullException.ThrowIfNull(connection);

        var ids = (roleIds ?? []).Distinct().ToList();
        if (ids.Count == 0)
            return [];

        var role = RoleRow.Fields;
        var fld = RolePermissionRow.Fields;
        return [.. connection.List<RoleRow>(q => q.Select(role.RoleName).Where(role.RoleId.In(ids)))
            .Select(x => GetRolePermissionKey(x.RoleName))
            .Concat(connection.List<RolePermissionRow>(q => q.Select(fld.PermissionKey).Where(fld.RoleId.In(ids)))
                .Select(x => x.PermissionKey!))
            .Distinct(StringComparer.OrdinalIgnoreCase)];
    }
}
