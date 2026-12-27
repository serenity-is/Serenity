using MyRepository = Serene.Administration.Repositories.UserRoleRepository;
using MyRow = Serene.Administration.UserRoleRow;

namespace Serene.Administration.Endpoints;

[Route("Services/Administration/UserRole/[action]")]
[ConnectionKey(typeof(MyRow)), ServiceAuthorize(typeof(MyRow))]
public class UserRoleEndpoint : ServiceEndpoint
{
    [HttpPost, AuthorizeUpdate(typeof(MyRow))]
    public SaveResponse Update(IUnitOfWork uow, UserRoleUpdateRequest request,
        [FromServices] IPermissionGrantValidator grants)
    {
        return new MyRepository(Context).Update(uow, request, grants);
    }

    [HttpPost, AuthorizeList(typeof(MyRow))]
    public UserRoleListResponse List(IDbConnection connection, UserRoleListRequest request)
    {
        return new MyRepository(Context).List(connection, request);
    }
}
