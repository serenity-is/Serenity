using MyRow = Serene.Administration.RoleRow;

namespace Serene.Administration;

public interface IRoleDeleteHandler : IDeleteHandlerAsync<MyRow> { }

public class RoleDeleteHandler(IRequestContext context, IPermissionGrantValidator grants)
    : DeleteRequestHandlerAsync<MyRow>(context), IRoleDeleteHandler
{
    private readonly IPermissionGrantValidator grants = grants ?? throw new ArgumentNullException(nameof(grants));

    protected override async Task ValidateRequestAsync(CancellationToken cancellationToken = default)
    {
        await base.ValidateRequestAsync(cancellationToken);

        // deleting a role revokes its permissions from its members
        grants.ValidateGrants(RolePermissionHelper.GetGrantedKeys(Connection, [Row.RoleId!.Value]));
    }

    protected override async Task OnBeforeDeleteAsync(CancellationToken cancellationToken = default)
    {
        await base.OnBeforeDeleteAsync(cancellationToken);

        Cache.InvalidateOnCommit(UnitOfWork, RolePermissionRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, UserRoleRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, UserPermissionRow.Fields);

        // the permissions and the members of the role go with it, as their foreign keys would stop the delete
        var roleId = Row.RoleId!.Value;
        new SqlDelete(RolePermissionRow.Fields.TableName)
            .Where(RolePermissionRow.Fields.RoleId == roleId)
            .Execute(Connection, ExpectedRows.Ignore);
        new SqlDelete(UserRoleRow.Fields.TableName)
            .Where(UserRoleRow.Fields.RoleId == roleId)
            .Execute(Connection, ExpectedRows.Ignore);
    }
}