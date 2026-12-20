namespace Serenity.Demo.Northwind;

/// <summary>
/// Adds the links of the samples page, and of the pages whose tabs are samples, to the menu if there are any samples in the
/// application.
/// </summary>
public class SamplesNavigationSource(ITypeSource typeSource) : INavigationItemSource
{
    /// <inheritdoc/>
    public List<NavigationItemAttribute> GetItems()
    {
        return SampleList.Any(typeSource) ?
            [new NavigationLinkAttribute(10, SamplesNavigation.AllSamples, typeof(SamplesPage)), .. SampleTabs.GetLinks(typeSource)] : [];
    }
}
