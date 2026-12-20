using Microsoft.AspNetCore.Html;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Rendering;
using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Demo.Northwind;

/// <summary>
/// The pages whose tabs are samples, see <see cref="SampleTabsAttribute"/>.
/// </summary>
public static class SampleTabs
{
    /// <summary>
    /// Gets the links of the pages that have any tabs, for the menu.
    /// </summary>
    public static IEnumerable<NavigationLinkAttribute> GetLinks(ITypeSource typeSource)
    {
        ArgumentNullException.ThrowIfNull(typeSource);

        var tabs = typeSource.GetAssemblyAttributes<SampleTabAttribute>().OrderBy(x => x.Order)
            .ToLookup(x => x.Category, StringComparer.OrdinalIgnoreCase);

        foreach (var page in typeSource.GetAssemblyAttributes<SampleTabsAttribute>())
        {
            if (!tabs[page.FullPath].Any())
                continue;

            yield return new NavigationLinkAttribute((int)page.Order, page.FullPath!, page.Address,
                permission: tabs[page.FullPath].First().Permission)
            {
                ItemClass = tabs[page.FullPath].Any(x => x.IsNew) ? "hot" : null
            };
        }
    }

    /// <summary>
    /// Gets the tabs of a page that the user has the permission for and whose features are on.
    /// </summary>
    public static IEnumerable<SampleTabAttribute> GetTabs(SampleTabsAttribute page, ITypeSource typeSource,
        IPermissionService permissions, IFeatureToggles? featureToggles)
    {
        ArgumentNullException.ThrowIfNull(page);
        ArgumentNullException.ThrowIfNull(typeSource);
        ArgumentNullException.ThrowIfNull(permissions);

        return typeSource.GetAssemblyAttributes<SampleTabAttribute>()
            .Where(x => string.Equals(x.Category, page.FullPath, StringComparison.OrdinalIgnoreCase))
            .Where(x => string.IsNullOrEmpty(x.Permission) || permissions.HasPermission(x.Permission))
            .Where(x => x.RequireFeatures is not { Length: > 0 } || featureToggles is null ||
                featureToggles.IsEnabled(x.RequireFeatures, x.RequireAnyFeature))
            .OrderBy(x => x.Order);
    }

    /// <summary>
    /// Gets the title of a page or a tab in the language of the user, which is the text of its path in the menu.
    /// </summary>
    public static string? GetTitle(NavigationItemAttribute item, ITextLocalizer localizer)
    {
        ArgumentNullException.ThrowIfNull(item);
        ArgumentNullException.ThrowIfNull(localizer);

        return localizer.TryGet("Navigation." + item.FullPath) ?? item.Title;
    }

    /// <summary>
    /// Renders the tabs of the page that the current sample is in, in a template that the script of the sample puts under the
    /// heading along with its info box. Renders nothing for a sample that is not in a tab.
    /// </summary>
    public static IHtmlContent RenderSampleTabs(this IHtmlHelper html)
    {
        ArgumentNullException.ThrowIfNull(html);

        var services = html.ViewContext.HttpContext.RequestServices;
        var typeSource = services.GetRequiredService<ITypeSource>();

        if (html.ViewContext.ActionDescriptor is not ControllerActionDescriptor action ||
            typeSource.GetAssemblyAttributes<SampleTabAttribute>().FirstOrDefault(x =>
                x.Controller == action.ControllerTypeInfo && x.Action == action.MethodInfo.Name) is not { } current ||
            typeSource.GetAssemblyAttributes<SampleTabsAttribute>().FirstOrDefault(x =>
                string.Equals(x.FullPath, current.Category, StringComparison.OrdinalIgnoreCase)) is not { } page)
            return HtmlString.Empty;

        var localizer = services.GetRequiredService<ITextLocalizer>();
        var pageTitle = GetTitle(page, localizer);

        var list = new TagBuilder("ul");
        list.AddCssClass("nav nav-tabs");

        foreach (var tab in GetTabs(page, typeSource, services.GetRequiredService<IPermissionService>(),
            services.GetService<IFeatureToggles>()))
        {
            var link = new TagBuilder("a");
            link.AddCssClass("nav-link");
            link.Attributes["href"] = VirtualPathUtility.ToAbsolute(html.ViewContext.HttpContext, tab.Address);
            link.InnerHtml.Append(GetTitle(tab, localizer) ?? "");

            // the attributes may be other instances each time they are asked for
            if (tab.FullPath == current.FullPath)
            {
                link.AddCssClass("active");
                link.Attributes["aria-current"] = "page";
            }

            if (tab.IsNew)
            {
                var badge = new TagBuilder("span");
                badge.AddCssClass("sample-badge sample-badge-new");
                badge.InnerHtml.Append(SamplesPageTexts.New.ToString(localizer));
                link.InnerHtml.Append(" ");
                link.InnerHtml.AppendHtml(badge);
            }

            var item = new TagBuilder("li");
            item.AddCssClass("nav-item");
            item.InnerHtml.AppendHtml(link);
            list.InnerHtml.AppendHtml(item);
        }

        var nav = new TagBuilder("nav");
        nav.AddCssClass("s-sample-tabs");
        nav.Attributes["aria-label"] = pageTitle;
        nav.InnerHtml.AppendHtml(list);

        var template = new TagBuilder("template");
        template.Attributes["id"] = "SampleTabs";
        template.Attributes["data-title"] = pageTitle;
        template.InnerHtml.AppendHtml(nav);
        return template;
    }
}
