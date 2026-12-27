using MyRow = Serene.Administration.RoleRow;

namespace Serene.Administration;

public interface IRoleSaveHandler : ISaveHandlerAsync<MyRow> { }

public class RoleSaveHandler(IRequestContext context, IPermissionGrantValidator grants)
    : SaveRequestHandlerAsync<MyRow>(context), IRoleSaveHandler
{
    private readonly IPermissionGrantValidator grants = grants ?? throw new ArgumentNullException(nameof(grants));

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

        // it is what the application knows the role by, so it is changed only by who could grant its permissions, and the
        // old and new keys that its members have, e.g. "Role:Board"; a new role has only the last one
        grants.ValidateGrants([.. IsUpdate ? RolePermissionHelper.GetGrantedKeys(Connection, [Old.RoleId!.Value]) : [],
            RolePermissionHelper.GetRolePermissionKey(roleName)]);
    }

    protected override void InvalidateCacheOnCommit()
    {
        base.InvalidateCacheOnCommit();

        Cache.InvalidateOnCommit(UnitOfWork, UserPermissionRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, RolePermissionRow.Fields);
        Cache.InvalidateOnCommit(UnitOfWork, UserRoleRow.Fields);
    }
}