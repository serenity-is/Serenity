using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples;

public class DynamicNavigationSample(ISqlConnections sqlConnections) : INavigationItemSource
{
    public ISqlConnections SqlConnections { get; } = sqlConnections ??
            throw new ArgumentNullException(nameof(sqlConnections));

    public List<NavigationItemAttribute> GetItems()
    {
        var items = new List<NavigationItemAttribute>
        {
            new NavigationMenuAttribute(900, SamplesNavigation.PageElements + "/Dynamic Navigation")
        };

        // Add product categories as dynamic navigation items for demo purpose
        using (var connection = SqlConnections.NewFor<CategoryRow>())
        {
            var categories = connection.List<CategoryRow>();
            foreach (var category in categories)
                items.Add(new NavigationLinkAttribute(900,
                    path: SamplesNavigation.PageElements + "/Dynamic Navigation/" +
                        category.CategoryName!.Replace("/", "//", StringComparison.Ordinal),
                    url: "~/Northwind/Product?cat=" + category.CategoryID,
                    permission: PermissionKeys.General));
        }

        return items;
    }
}