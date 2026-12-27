using MyRepository = Serene.Administration.Repositories.RolePermissionRepository;
using MyRow = Serene.Administration.RolePermissionRow;

namespace Serene.Administration.Endpoints;

[Route("Services/Administration/RolePermission/[action]")]
[ConnectionKey(typeof(MyRow)), ServiceAuthorize(typeof(MyRow))]
public class RolePermissionEndpoint : ServiceEndpoint
{
    [HttpPost, AuthorizeUpdate(typeof(MyRow))]
    public SaveResponse Update(IUnitOfWork uow, RolePermissionUpdateRequest request,
        [FromServices] IPermissionGrantValidator grants)
    {
        return new MyRepository(Context).Update(uow, request, grants);
    }

    [HttpPost, AuthorizeList(typeof(MyRow))]
    public RolePermissionListResponse List(IDbConnection connection, RolePermissionListRequest request)
    {
        return new MyRepository(Context).List(connection, request);
    }
}
