using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Contains extensions to register entity services.
/// </summary>
public static class EntityServiceCollectionExtensions
{
    /// <summary>
    /// Adds the annotation types, sql connections, default row type registry, row fields provider and
    /// sensitive table registry.
    /// </summary>
    /// <param name="services">The services.</param>
    public static void AddEntities(this IServiceCollection services)
    {
        services.AddSqlConnections();
        services.AddAnnotationTypes();
        services.TryAddSingleton<IRowTypeRegistry, DefaultRowTypeRegistry>();
        services.TryAddSingleton<IRowFieldsProvider, DefaultRowFieldsProvider>();
        services.TryAddSingleton<ISensitiveTableRegistry, DefaultSensitiveTableRegistry>();
    }
}