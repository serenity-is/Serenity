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
}
