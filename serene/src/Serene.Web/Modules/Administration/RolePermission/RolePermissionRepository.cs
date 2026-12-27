using System.Data;
using MyRow = Serene.Administration.RolePermissionRow;

namespace Serene.Administration.Repositories;

public class RolePermissionRepository(IRequestContext context) : BaseRepository(context)
{
    public SaveResponse Update(IUnitOfWork uow, RolePermissionUpdateRequest request, IPermissionGrantValidator grants)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(grants);
        ArgumentNullException.ThrowIfNull(request.RoleID);
        ArgumentNullException.ThrowIfNull(request.Permissions);

        var roleID = request.RoleID.Value;
        var oldList = new HashSet<string>(
            GetExisting(uow.Connection, roleID)
            .Select(x => x.PermissionKey!), StringComparer.OrdinalIgnoreCase);

        var newList = new HashSet<string>([.. request.Permissions],
            StringComparer.OrdinalIgnoreCase);

        if (oldList.SetEquals(newList))
            return new SaveResponse();

        // only the ones that change, so a role can be edited by someone who can't grant some of its permissions
        var added = newList.Except(oldList, StringComparer.OrdinalIgnoreCase).ToList();
        grants.ValidateGrants(oldList.Except(newList, StringComparer.OrdinalIgnoreCase).Concat(added));
        grants.ValidateListed(added);

        var fld = MyRow.Fields;
        foreach (var k in oldList)
        {
            if (newList.Contains(k))
                continue;

            new SqlDelete(fld.TableName)
                .Where(
                    fld.RoleId == roleID &
                    fld.PermissionKey == k)
                .Execute(uow.Connection);
        }

        foreach (var k in newList)
        {
            if (oldList.Contains(k))
                continue;

            uow.Connection.Insert(new MyRow
            {
                RoleId = roleID,
                PermissionKey = k
            });
        }

        Cache.InvalidateOnCommit(uow, fld);
        Cache.InvalidateOnCommit(uow, UserPermissionRow.Fields);

        return new SaveResponse();
    }

    private List<MyRow> GetExisting(IDbConnection connection, int roleId)
    {
        return connection.List<MyRow>(q =>
        {
            var fld = MyRow.Fields;
            q.Select(fld.RolePermissionId, fld.PermissionKey)
                .Where(fld.RoleId == roleId);
        });
    }

    public RolePermissionListResponse List(IDbConnection connection, RolePermissionListRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.RoleID is null)
            throw new ArgumentNullException(nameof(request.RoleID));

        var response = new RolePermissionListResponse
        {
            Entities = [.. GetExisting(connection, request.RoleID.Value).Select(x => x.PermissionKey!)]
        };

        return response;
    }
}