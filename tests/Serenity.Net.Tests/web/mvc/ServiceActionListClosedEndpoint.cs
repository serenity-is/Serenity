namespace Serenity.Services;

/// <summary>A class with a permission, for <see cref="ServiceActionListTests"/>.</summary>
[Route("Services/ListTest/Closed/[action]"), ServiceAuthorize("Some")]
public class ServiceActionListClosedEndpoint : ServiceEndpoint
{
    [HttpPost]
    public ServiceResponse Post(ServiceRequest request) => new();

    public ServiceResponse Any(ServiceRequest request) => new();

    [HttpGet]
    public ServiceResponse Get(ServiceRequest request) => new();

    [HttpGet]
    public ServiceResponse GetWithTransaction(IUnitOfWork uow, ServiceRequest request) => new();
}
