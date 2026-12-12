using MyRow = Serene.Administration.RoleRow;

namespace Serene.Administration;

public interface IRoleSaveHandler : ISaveHandlerAsync<MyRow> { }

public class RoleSaveHandler(IRequestContext context)
    : SaveRequestHandlerAsync<MyRow>(context), IRoleSaveHandler
{
    protected override void InvalidateCacheOnCommit()
    {
        base.InvalidateCacheOnCommit();

        Cache.InvalidateOnCommit(UnitOfWork, UserPermissionRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, RolePermissionRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, UserRoleRow.Fields);
    }
}