using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Demo.Northwind;

/// <summary>
/// Lists the samples that are declared with a <see cref="SampleLinkAttribute"/> or a <see cref="SampleTabAttribute"/>.
/// </summary>
public static class SampleList
{
    /// <summary>
    /// Returns true if there are samples in the application, e.g. the package of the basic samples is installed.
    /// </summary>
    public static bool Any(ITypeSource typeSource)
    {
        ArgumentNullException.ThrowIfNull(typeSource);

        return typeSource.GetAssemblyAttributes<SampleLinkAttribute>().Any() ||
            typeSource.GetAssemblyAttributes<SampleTabAttribute>().Any();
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
        var featureToggles = serviceProvider.GetService<IFeatureToggles>();

        Dictionary<string, SampleTabsAttribute> pages;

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
                else if (item.Url != null && item.FullPath != null && pages.TryGetValue(item.FullPath, out var page))
                {
                    var tabs = SampleTabs.GetTabs(page, typeSource, permissions, featureToggles).ToList();
                    var edition = tabs.Select(x => x.Edition).Distinct().Count() == 1 ? tabs[0].Edition : null;
                    if (tabs.Count > 0)
                        items.Add(new()
                        {
                            Title = title,
                            Topic = topic,
                            Description = tabs.Count == 1 ? tabs[0].Description : page.Description,
                            Url = item.Url,
                            IsNew = tabs.Any(x => x.IsNew),
                            Edition = edition,
                            Tabs = [.. tabs.Select(x => new SampleTabItem
                            {
                                Title = SampleTabs.GetTitle(x, localizer),
                                Description = x.Description,
                                Url = x.Address,
                                Since = x.Since,
                                IsNew = x.IsNew,
                                Edition = edition is null ? x.Edition : null
                            })]
                        });
                }

                collect(item.Children, title, samples);
            }
        }

        var samples = typeSource.GetAssemblyAttributes<SampleLinkAttribute>()
            .GroupBy(x => x.FullPath!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(x => x.Key, x => x.First(), StringComparer.OrdinalIgnoreCase);
        pages = typeSource.GetAssemblyAttributes<SampleTabsAttribute>()
            .GroupBy(x => x.FullPath!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(x => x.Key, x => x.First(), StringComparer.OrdinalIgnoreCase);

        // the menu checks the permissions and the features, and has the order of the samples
        var links = NavigationHelper.ByCategory(typeSource.GetAssemblyAttributes<NavigationItemAttribute>()
            .Concat(SampleTabs.GetLinks(typeSource))
            .Where(x => x.FullPath == SamplesNavigation.Root ||
                x.FullPath?.StartsWith(SamplesNavigation.Root + "/", StringComparison.OrdinalIgnoreCase) == true)
            .Where(x => x.RequireFeatures is not { Length: > 0 } || featureToggles is null ||
                featureToggles.IsEnabled(x.RequireFeatures, x.RequireAnyFeature)));

        collect(NavigationHelper.ConvertToNavigationItems(permissions, links, resolveUrl: null), topic: null, samples);
        return items;
    }
}
