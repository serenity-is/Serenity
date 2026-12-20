using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Demo.Northwind;

/// <summary>
/// Lists the samples that are declared with a <see cref="SampleLinkAttribute"/>.
/// </summary>
public static class SampleList
{
    /// <summary>
    /// Returns true if there are samples in the application, e.g. the package of the basic samples is installed.
    /// </summary>
    public static bool Any(ITypeSource typeSource)
    {
        ArgumentNullException.ThrowIfNull(typeSource);

        return typeSource.GetAssemblyAttributes<SampleLinkAttribute>().Any();
    }

    /// <summary>
    /// Gets the samples that the user has the permission for and whose features are on, in the order of the menu.
    /// </summary>
    public static List<SampleListItem> GetItems(ITypeSource typeSource, IPermissionService permissions,
        ITextLocalizer localizer, IServiceProvider serviceProvider)
    {
        ArgumentNullException.ThrowIfNull(typeSource);
        ArgumentNullException.ThrowIfNull(permissions);
        ArgumentNullException.ThrowIfNull(localizer);
        ArgumentNullException.ThrowIfNull(serviceProvider);

        var items = new List<SampleListItem>();

        void collect(IEnumerable<NavigationItem> siblings, string? topic, Dictionary<string, SampleLinkAttribute> samples)
        {
            foreach (var item in siblings)
            {
                var title = localizer.TryGet("Navigation." + item.FullPath) ?? item.Title;

                if (item.Url != null && item.FullPath != null && samples.TryGetValue(item.FullPath, out var sample))
                    items.Add(new()
                    {
                        Title = title,
                        Topic = topic,
                        Description = sample.Description,
                        Url = item.Url,
                        Since = sample.Since,
                        IsNew = sample.IsNew,
                        Edition = sample.Edition
                    });

                collect(item.Children, title, samples);
            }
        }

        var samples = typeSource.GetAssemblyAttributes<SampleLinkAttribute>()
            .GroupBy(x => x.FullPath!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(x => x.Key, x => x.First(), StringComparer.OrdinalIgnoreCase);

        // the menu checks the permissions and the features, and has the order of the samples
        var featureToggles = serviceProvider.GetService<IFeatureToggles>();
        var links = NavigationHelper.ByCategory(typeSource.GetAssemblyAttributes<NavigationItemAttribute>()
            .Where(x => x.FullPath == SamplesNavigation.Root ||
                x.FullPath?.StartsWith(SamplesNavigation.Root + "/", StringComparison.OrdinalIgnoreCase) == true)
            .Where(x => x.RequireFeatures is not { Length: > 0 } || featureToggles is null ||
                featureToggles.IsEnabled(x.RequireFeatures, x.RequireAnyFeature)));

        collect(NavigationHelper.ConvertToNavigationItems(permissions, links, resolveUrl: null), topic: null, samples);
        return items;
    }
}
