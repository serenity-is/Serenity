using Microsoft.AspNetCore.Http;
using Serene.Administration;

namespace Serene.AppServices;

public class NavigationModelFactory(
    ITwoLevelCache cache,
    IHttpContextAccessor httpContextAccessor,
    IPermissionService permissions,
    IServiceProvider serviceProvider,
    ITypeSource typeSource,
    IUserAccessor userAccessor)
    : BaseNavigationModelFactory(cache, httpContextAccessor, permissions, serviceProvider, typeSource, userAccessor)
{
    protected override string GetCacheGroupKey()
    {
        return UserPermissionRow.Fields.GenerationKey;
    }
}
