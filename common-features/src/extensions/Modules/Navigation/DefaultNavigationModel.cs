using Serenity.Navigation;

namespace Serenity.Extensions;

/// <summary>
/// The navigation model that <see cref="BaseNavigationModelFactory"/> creates. Its active path has the active item and
/// the ones above it.
/// </summary>
public class DefaultNavigationModel : INavigationModel
{
    private List<NavigationItem>? activePath;

    /// <summary>The item of the current page, if there is one.</summary>
    public NavigationItem? ActiveItem
    {
        get;
        set
        {
            field = value;
            activePath = null;
        }
    }

    /// <summary>The items at the top.</summary>
    public List<NavigationItem> Items { get; set; } = [];

    IEnumerable<NavigationItem> INavigationModel.Items => Items;

    IEnumerable<NavigationItem> INavigationModel.ActivePath
    {
        get
        {
            if (activePath == null)
            {
                var path = new List<NavigationItem>();
                for (var current = ActiveItem; current != null; current = current.Parent)
                    path.Add(current);
                activePath = path;
            }

            return activePath;
        }
    }
}
