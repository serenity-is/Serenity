namespace Serenity.Demo.Northwind;

/// <summary>
/// A page that several samples share, each of them in a tab, see <see cref="SampleTabAttribute"/>. The samples can be in
/// different packages, and the page is only in the menu when there is one, see <see cref="SamplesNavigationSource"/>.
/// This item has no link of its own, it is for the text of the page and its place in the menu.
/// </summary>
/// <param name="order">The order of the page in its menu.</param>
/// <param name="path">The path of the page in the menu, e.g. "Samples/Grid Display/Columns".</param>
/// <param name="name">The name of the page in its address, e.g. "Columns" for ~/Samples/Columns.</param>
[AttributeUsage(AttributeTargets.Assembly, AllowMultiple = true)]
public class SampleTabsAttribute(int order, string path, string name)
    : NavigationItemAttribute(order, path, url: null, permission: null, icon: null)
{
    /// <summary>
    /// The name of the page in its address.
    /// </summary>
    public string Name { get; } = name ?? throw new ArgumentNullException(nameof(name));

    /// <summary>
    /// The address of the page. The ones of its tabs start with it, so the menu shows the page as the active one for them.
    /// </summary>
    public string Address => "~/Samples/" + Name;

    /// <summary>
    /// What the samples of the page show, in a sentence.
    /// </summary>
    public string? Description { get; set; }
}
