using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Routing;

namespace Serenity.Demo.Northwind;

/// <summary>
/// The address that a sample had before it became a part of another page, e.g. a tab of it, which redirects to the one it has now, as there may
/// be links to it, e.g. in the documents.
/// </summary>
/// <param name="template">The old address, e.g. "~/BasicSamples/WrappedHeaders". It can end with a parameter that the new one has too,
/// e.g. "{id?}".</param>
[AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
public sealed class MovedSampleAttribute(string template) : Attribute, IRouteTemplateProvider, IResourceFilter
{
    /// <summary>
    /// The old address.
    /// </summary>
    public string Template { get; } = template ?? throw new ArgumentNullException(nameof(template));

    // after the route of the new address, so that the links to the action have that one
    int? IRouteTemplateProvider.Order => 1;

    string? IRouteTemplateProvider.Name => null;

    /// <inheritdoc/>
    public void OnResourceExecuting(ResourceExecutingContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        // the filter is there for all addresses of the action
        if (context.ActionDescriptor is ControllerActionDescriptor action &&
            string.Equals(action.AttributeRouteInfo?.Template, Template.TrimStart('~', '/'), StringComparison.OrdinalIgnoreCase))
        {
            var url = NavigationItemAttribute.GetUrlFromController(action.ControllerTypeInfo, action.MethodInfo.Name);

            // which leaves the parameter out
            var parameter = Template[(Template.LastIndexOf('/') + 1)..];
            if (parameter.StartsWith('{'))
                url = url!.TrimEnd('/') + "/" + Uri.EscapeDataString(
                    context.RouteData.Values[parameter.Trim('{', '}', '?')]?.ToString() ?? "");

            context.Result = new LocalRedirectResult(url!.TrimEnd('/') + context.HttpContext.Request.QueryString, permanent: true);
        }
    }

    /// <inheritdoc/>
    public void OnResourceExecuted(ResourceExecutedContext context)
    {
    }
}
