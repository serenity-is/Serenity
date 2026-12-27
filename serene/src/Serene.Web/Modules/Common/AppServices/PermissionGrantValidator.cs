using Microsoft.Extensions.Caching.Memory;

namespace Serene.AppServices;

/// <summary>
/// Checks who can grant which permissions, and change which accounts, without asking for the password again before the
/// sensitive ones, as there is no page to confirm it.
/// </summary>
public class PermissionGrantValidator(IPermissionService permissions,
    IUserAccessor userAccessor,
    IOptions<PermissionGrantOptions> grantOptions,
    IOptions<PermissionServiceOptions> serviceOptions,
    IMemoryCache memoryCache,
    ITypeSource typeSource,
    ITextLocalizer localizer,
    IUserGrantedPermissionsProvider? grantedPermissions = null,
    IPermissionKeyLister? keyLister = null) :
    Serenity.Extensions.PermissionGrantValidator(permissions, userAccessor, grantOptions, serviceOptions, memoryCache, typeSource,
        localizer, grantedPermissions, keyLister, elevation: null)
{
}
