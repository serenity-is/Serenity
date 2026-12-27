using Serene.Administration;

namespace Serene.AppServices;

/// <summary>
/// Gives the permissions that a user is granted, from the roles and the user's own grants, without the user's own revokes,
/// so the permission grant validator can tell whether an administrator could have granted them all before changing the
/// account of the user.
/// </summary>
public class UserGrantedPermissionsProvider(ISqlConnections sqlConnections) : IUserGrantedPermissionsProvider
{
    private readonly ISqlConnections sqlConnections = sqlConnections ?? throw new ArgumentNullException(nameof(sqlConnections));

    public IEnumerable<string> GetGrantedPermissions(string userId)
    {
        if (!int.TryParse(userId, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id))
            return [];

        using var connection = sqlConnections.NewFor<UserPermissionRow>();
        var userRoles = UserRoleRow.Fields;
        var result = new HashSet<string>(RolePermissionHelper.GetGrantedKeys(connection,
            connection.List<UserRoleRow>(q => q
                .Select(userRoles.RoleId)
                .Where(userRoles.UserId == id)).Select(x => x.RoleId!.Value)), StringComparer.OrdinalIgnoreCase);

        var fld = UserPermissionRow.Fields;
        foreach (var own in connection.List<UserPermissionRow>(q => q
            .Select(fld.PermissionKey, fld.Granted)
            .Where(fld.UserId == id)))
        {
            if (own.Granted != false)
                result.Add(own.PermissionKey!);
            else
                result.Remove(own.PermissionKey!);
        }

        return result;
    }
}
