namespace Serenity.Demo.Northwind;

/// <summary>
/// A sample that is a tab of a page, see <see cref="SampleTabsAttribute"/>. It is a page of its own, whose address starts
/// with the one of the page with the tabs. It has no link in the menu, only its title is translated like the ones there.
/// </summary>
[AttributeUsage(AttributeTargets.Assembly, AllowMultiple = true)]
public class SampleTabAttribute : NavigationItemAttribute
{
    /// <summary>
    /// Creates a new instance of the attribute.
    /// </summary>
    /// <param name="order">The order of the tab in its page.</param>
    /// <param name="path">The path of the page, and the title of the tab, e.g. "Samples/Grid Display/Columns/Column Groups".</param>
    /// <param name="controller">The controller of the sample.</param>
    /// <param name="action">The action of the sample.</param>
    public SampleTabAttribute(int order, string path, Type controller, string action)
        : base(order, path, url: null, NavigationLinkAttribute.GetPermissionFromController(controller, action), icon: null)
    {
        Controller = controller;
        Action = action;
        Address = GetUrlFromController(controller, action)!;

        if (NavigationLinkAttribute.GetFeaturesFromController(controller, action, out var requireAny) is string[] features)
        {
            RequireFeatures = features;
            RequireAnyFeature = requireAny;
        }
    }

    /// <summary>
    /// The controller of the sample.
    /// </summary>
    public Type Controller { get; }

    /// <summary>
    /// The action of the sample.
    /// </summary>
    public string Action { get; }

    /// <summary>
    /// The address of the sample.
    /// </summary>
    public string Address { get; }

    /// <summary>
    /// What the sample shows, in a sentence.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// The version that the sample was added in, see <see cref="SampleLinkAttribute.Since"/>.
    /// </summary>
    public string? Since { get; set; }

    /// <summary>
    /// The edition that the sample is only available in, e.g. "StartSharp".
    /// </summary>
    public string? Edition { get; protected set; }

    /// <summary>
    /// Whether the sample was added recently.
    /// </summary>
    public bool IsNew => SampleLinkAttribute.IsNewIn(Since, typeof(SampleTabAttribute).Assembly.GetName().Version);
}
