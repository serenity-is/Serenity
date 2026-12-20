using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Demo.Northwind;

/// <summary>
/// The page that lists the samples.
/// </summary>
[PageAuthorize]
public class SamplesPage : Controller
{
    /// <summary>
    /// Shows the samples.
    /// </summary>
    [Route("Samples")]
    public ActionResult Index([FromServices] ITypeSource typeSource, [FromServices] IPermissionService permissions,
        [FromServices] ITextLocalizer localizer)
    {
        return this.PanelPage(ESM.SamplesPage, SamplesPageTexts.PageTitle, options: new SamplesPageOptions
        {
            Samples = SampleList.GetItems(typeSource, permissions, localizer, HttpContext.RequestServices)
        });
    }

    /// <summary>
    /// Opens the first tab of a page whose tabs are samples, see <see cref="SampleTabsAttribute"/>.
    /// </summary>
    [Route("Samples/{name}")]
    public ActionResult Tabs(string name, [FromServices] ITypeSource typeSource, [FromServices] IPermissionService permissions)
    {
        var page = typeSource.GetAssemblyAttributes<SampleTabsAttribute>()
            .FirstOrDefault(x => string.Equals(x.Name, name, StringComparison.OrdinalIgnoreCase));
        var tab = page is null ? null : SampleTabs.GetTabs(page, typeSource, permissions,
            HttpContext.RequestServices.GetService<IFeatureToggles>()).FirstOrDefault();

        return tab is null ? NotFound() : LocalRedirect(tab.Address);
    }
}
