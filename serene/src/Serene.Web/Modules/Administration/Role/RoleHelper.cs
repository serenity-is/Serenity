using MyRow = Serene.Administration.RoleRow;

namespace Serene.Administration;

public static class RoleHelper
{
    private static MyRow.RowFields Fld { get { return MyRow.Fields; } }
    public static Dictionary<int, MyRow> GetRoleById(ITwoLevelCache cache, ISqlConnections sqlConnections)
    {
        ArgumentNullException.ThrowIfNull(cache);

        return cache.GetLocalStoreOnly("RoleById", TimeSpan.Zero,
            Fld.GenerationKey, () =>
            {
                ArgumentNullException.ThrowIfNull(sqlConnections);

                using var connection = sqlConnections.NewFor<MyRow>();
                return connection.List<MyRow>().ToDictionary(x => x.RoleId!.Value);
            })!;
    }

    /// <summary>
    /// Checks whether a role has the given name, ignoring case.
    /// </summary>
    /// <param name="connection">The connection.</param>
    /// <param name="roleName">The name of a role.</param>
    /// <param name="exceptRoleId">The ID of the role to leave out, which is the one that is saved.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    public static async Task<bool> IsNameInUseAsync(IDbConnection connection, string roleName, int? exceptRoleId,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ArgumentException.ThrowIfNullOrEmpty(roleName);

        // what the database takes as equal, e.g. also ignoring accents, as it does when it loads the permissions
        var others = exceptRoleId is null ? Criteria.Empty : Fld.RoleId != exceptRoleId.Value;
        if (await connection.ExistsAsync<MyRow>(others & Fld.RoleName == roleName, cancellationToken).ConfigureAwait(false))
            return true;

        // the cached permissions ignore case, also when the database does not
        var roles = await connection.ListAsync<MyRow>(q => q.Select(Fld.RoleName).Where(others), cancellationToken).ConfigureAwait(false);
        return roles.Any(x => string.Equals(x.RoleName?.Trim(), roleName, StringComparison.OrdinalIgnoreCase));
    }
}
