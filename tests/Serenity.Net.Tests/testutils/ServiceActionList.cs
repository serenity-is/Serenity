using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc.ActionConstraints;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Testing;

/// <summary>
/// The actions of all services (<see cref="ServiceEndpoint"/>) of an application and its packages, as MVC finds them, to check
/// that none of them is open by mistake.
/// </summary>
public static class ServiceActionList
{
    /// <summary>Lists the service actions, also the ones whose feature is turned off in the settings.</summary>
    /// <param name="webAssembly">The assembly of the web application</param>
    public static IReadOnlyList<ControllerActionDescriptor> Load(Assembly webAssembly)
    {
        var services = new ServiceCollection();
        services.AddLogging();
        // MVC takes the packages with controllers from the assembly with this name
        services.AddSingleton<IWebHostEnvironment>(new MockWebHostEnvironment(applicationName: webAssembly.GetName().Name));
        services.AddControllers();
        services.AddServiceEndpointConventions();

        using var provider = services.BuildServiceProvider();
        return [.. provider.GetRequiredService<IActionDescriptorCollectionProvider>().ActionDescriptors.Items
            .OfType<ControllerActionDescriptor>()
            .Where(x => typeof(ServiceEndpoint).IsAssignableFrom(x.ControllerTypeInfo))
            .OrderBy(GetAddress, StringComparer.OrdinalIgnoreCase)];
    }

    /// <summary>
    /// Finds the services that can be called with another method than POST, and the ones that don't say who can call them.
    /// </summary>
    /// <param name="actions">The actions</param>
    /// <param name="alsoGet">The addresses of the services that may be called with GET. They must only read, as a GET has no
    /// antiforgery token, so a link on another site can call them as the user.</param>
    public static IReadOnlyList<string> FindProblems(IEnumerable<ControllerActionDescriptor> actions, IEnumerable<string> alsoGet)
    {
        var problems = new List<string>();
        var unused = alsoGet.ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var action in actions)
        {
            var name = $"{GetAddress(action)} ({action.ControllerTypeInfo.FullName}.{action.MethodInfo.Name})";

            if (!HasAccessAttribute(action))
                problems.Add($"{name} doesn't say who can call it. Add an attribute like [ServiceAuthorize] to it or to its class, " +
                    "or [AllowAnonymous] if it is for everybody.");

            if (IsOnlyPost(action))
                continue;

            if (!unused.Remove(GetAddress(action)))
                problems.Add($"{name} can be called with GET, which has no antiforgery token. Add [HttpPost] to it.");
            else if (action.MethodInfo.GetParameters().Any(x => x.ParameterType == typeof(IUnitOfWork)))
                problems.Add($"{name} can be called with GET, but it has a transaction, so it may change data. Add [HttpPost] to it.");
        }

        problems.AddRange(unused.Select(x => $"{x} is in the list of services that may be called with GET, but there is no such service. " +
            "Remove it from the list."));
        return problems;
    }

    private static string GetAddress(ControllerActionDescriptor action) => action.AttributeRouteInfo?.Template ?? "";

    private static bool IsOnlyPost(ControllerActionDescriptor action)
    {
        var constraints = action.ActionConstraints?.OfType<HttpMethodActionConstraint>().ToArray() ?? [];
        return constraints.Length > 0 && constraints.All(x => x.HttpMethods.All(HttpMethods.IsPost));
    }

    private static bool HasAccessAttribute(ControllerActionDescriptor action) =>
        action.FilterDescriptors.Any(x => x.Filter is ServiceAuthorizeAttribute or PageAuthorizeAttribute) ||
        action.EndpointMetadata.Any(x => x is IAuthorizeData or IAllowAnonymous);
}
