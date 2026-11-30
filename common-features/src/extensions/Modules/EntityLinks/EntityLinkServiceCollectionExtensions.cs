using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Contains extensions to register the links of the records.
/// </summary>
public static class EntityLinkServiceCollectionExtensions
{
    /// <summary>
    /// Adds the <see cref="EntityLinkResolver"/> as the <see cref="IEntityLinkResolver"/>, and the
    /// <see cref="DefaultEntityLinkProvider"/>. Register more <see cref="IEntityLinkProvider"/>s with
    /// <c>services.TryAddEnumerable(ServiceDescriptor.Singleton&lt;IEntityLinkProvider, MyProvider&gt;())</c>.
    /// </summary>
    /// <param name="services">The services.</param>
    public static IServiceCollection AddEntityLinks(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);
        services.TryAddSingleton<IEntityLinkResolver, EntityLinkResolver>();
        services.TryAddEnumerable(ServiceDescriptor.Singleton<IEntityLinkProvider, DefaultEntityLinkProvider>());
        return services;
    }
}
