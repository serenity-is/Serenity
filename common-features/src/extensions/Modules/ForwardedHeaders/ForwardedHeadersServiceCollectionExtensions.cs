using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Contains extensions to configure the forwarded headers middleware from settings
/// </summary>
public static class ForwardedHeadersServiceCollectionExtensions
{
    /// <summary>
    /// Configures <see cref="ForwardedHeadersOptions"/> from <see cref="ForwardedHeadersSettings"/>
    /// (the <c>ForwardedHeaders</c> section of appsettings.json), e.g. the known proxies and networks to accept
    /// the forwarded headers from. Call <c>app.UseForwardedHeaders()</c> in the request pipeline to activate it.
    /// </summary>
    /// <param name="services">The service collection.</param>
    public static IServiceCollection AddForwardedHeadersSettings(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);
        services.AddOptions<ForwardedHeadersSettings>();
        services.AddSingleton<IConfigureOptions<ForwardedHeadersOptions>, ConfigureForwardedHeadersOptions>();
        return services;
    }
}
