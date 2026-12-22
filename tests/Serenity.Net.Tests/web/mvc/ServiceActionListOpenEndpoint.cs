using Microsoft.AspNetCore.Authorization;

namespace Serenity.Services;

/// <summary>A class without a permission, for <see cref="ServiceActionListTests"/>.</summary>
[Route("Services/ListTest/Open/[action]")]
public class ServiceActionListOpenEndpoint : ServiceEndpoint
{
    [HttpPost]
    public ServiceResponse Forgotten(ServiceRequest request) => new();

    [HttpPost, AllowAnonymous]
    public ServiceResponse ForVisitors(ServiceRequest request) => new();

    [HttpPost, ServiceAuthorize("Some")]
    public ServiceResponse WithPermission(ServiceRequest request) => new();
}
