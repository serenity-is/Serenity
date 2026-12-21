using MyRow = Serene.Administration.RoleRow;

namespace Serene.Administration;

public interface IRoleSaveHandler : ISaveHandlerAsync<MyRow> { }

public class RoleSaveHandler(IRequestContext context)
    : SaveRequestHandlerAsync<MyRow>(context), IRoleSaveHandler
{
    protected override async Task ValidateRequestAsync(CancellationToken cancellationToken = default)
    {
        await base.ValidateRequestAsync(cancellationToken).ConfigureAwait(false);

        var roleName = Row.RoleName.TrimToNull();
        if (roleName is null || (IsUpdate && string.Equals(roleName, Old.RoleName.TrimToNull(), StringComparison.Ordinal)))
            return;

        // the permissions of a role are loaded by its name, so two roles with the same one would share them
        if (await RoleHelper.IsNameInUseAsync(Connection, roleName, IsUpdate ? Old.RoleId : null, cancellationToken).ConfigureAwait(false))
            throw new ValidationError("UniqueViolation", nameof(MyRow.RoleName),
                "Another role has the same name. Please choose another!");
    }

    protected override void InvalidateCacheOnCommit()
    {
        base.InvalidateCacheOnCommit();

        Cache.InvalidateOnCommit(UnitOfWork, UserPermissionRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, RolePermissionRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, UserRoleRow.Fields);
    }
}