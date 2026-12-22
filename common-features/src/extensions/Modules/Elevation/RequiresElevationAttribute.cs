using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Web;

/// <summary>
/// Used for critical methods that needs additional authentication. Like account link/unlinking.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public class RequiresElevationAttribute : Attribute, IResourceFilter
{
    /// <inheritdoc />
    public void OnResourceExecuting(ResourceExecutingContext context)
    {
        var elevationHandler = context.HttpContext.RequestServices.GetRequiredService<IElevationHandler>();

        var method = context.HttpContext.Request.Method;
        
        try
        {
            elevationHandler.ValidateElevationToken();
        }
        catch (Exception ex)
        {
            if (!string.Equals(method, "GET", StringComparison.OrdinalIgnoreCase))
            {
                if (ex is not ValidationError error)
                    throw;

                // the filters that turn the exceptions of the services into responses don't see the ones of a resource
                // filter, and the page needs the response to ask for the password
                context.Result = new JsonResult(new ServiceResponse
                {
                    Error = new ServiceError
                    {
                        Code = error.ErrorCode,
                        Arguments = error.Arguments,
                        Message = error.Message
                    }
                })
                { StatusCode = Microsoft.AspNetCore.Http.StatusCodes.Status400BadRequest };
                return;
            }

            // an impersonator can't confirm the password of the impersonated user, so the page is not available
            if (ex is ValidationError { ErrorCode: Serenity.Extensions.ImpersonationExtensions.RestrictedCode })
            {
                context.Result = new Microsoft.AspNetCore.Mvc.ContentResult
                {
                    StatusCode = Microsoft.AspNetCore.Http.StatusCodes.Status403Forbidden,
                    ContentType = "text/plain; charset=utf-8",
                    Content = ex.Message
                };
                return;
            }

            var userRetrieveService = context.HttpContext.RequestServices.GetRequiredService<IUserRetrieveService>();

            // with the path base, e.g. of a virtual directory, and the query string, so the user returns to the same page
            var path = Microsoft.AspNetCore.Http.Extensions.UriHelper.GetEncodedPathAndQuery(context.HttpContext.Request);
            if (string.IsNullOrEmpty(path))
                path = "/";

            // a user without a password sets one, unless an external provider linked to the account can confirm instead,
            // which the elevation page offers
            if (userRetrieveService.GetUserDefinition(context.HttpContext.User) is IHasPassword { HasPassword: false } &&
                (context.HttpContext.RequestServices.GetService<Serenity.Extensions.IExternalElevationProviders>()?
                    .GetProviders(context.HttpContext.User).Count ?? 0) == 0)
                context.Result = new LocalRedirectResult("~/Account/SetPassword?reason=elevate");
            else
                context.Result = new LocalRedirectResult("~/Account/Elevate?returnUrl=" + Uri.EscapeDataString(path));
        }
        
    }

    /// <inheritdoc />
    public void OnResourceExecuted(ResourceExecutedContext context)
    {
    }
}