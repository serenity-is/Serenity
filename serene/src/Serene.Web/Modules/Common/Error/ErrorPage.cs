using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;

namespace Serene.Common.Pages;

/// <summary>
/// The page that UseExceptionHandler in Startup.cs shows for a request that failed.
/// </summary>
public class ErrorPage : Controller
{
    // the handler runs it with the method of the request that failed, for any user and without an antiforgery token
    [Route("Home/Error"), IgnoreAntiforgeryToken, AllowDuringAccountSetup, ApiExplorerSettings(IgnoreApi = true)]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public ActionResult Index()
    {
        // nothing failed when somebody opens the address
        if (HttpContext.Features.Get<IExceptionHandlerFeature>() == null)
            return NotFound();

        Response.StatusCode = StatusCodes.Status500InternalServerError;
        return View(MVC.Views.Shared.Error);
    }
}
