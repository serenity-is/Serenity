using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Serenity.Extensions;

/// <summary>
/// Extensions for the requests that the pages make by themselves, see <see cref="PassiveRequestAttribute"/>.
/// </summary>
public static class PassiveRequestExtensions
{
    /// <summary>
    /// Gets whether a request is one that a page made by itself. The routing has to run before, as it does in front of the
    /// authentication.
    /// </summary>
    /// <param name="context">The context of the request.</param>
    public static bool IsPassiveRequest(this HttpContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        return context.GetEndpoint()?.Metadata.GetMetadata<PassiveRequestAttribute>() != null;
    }

    /// <summary>
    /// Makes the requests of <see cref="PassiveRequestAttribute"/> not extend the sign-in cookie.
    /// </summary>
    /// <param name="services">The services.</param>
    public static IServiceCollection AddPassiveRequests(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);
        services.TryAddEnumerable(ServiceDescriptor.Singleton<IPostConfigureOptions<CookieAuthenticationOptions>, PassiveRequestCookieSetup>());
        return services;
    }
}
