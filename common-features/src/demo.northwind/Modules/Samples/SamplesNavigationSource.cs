namespace Serenity.Demo.Northwind;

/// <summary>
/// Adds the link of the samples page to the menu if there are any samples in the application.
/// </summary>
public class SamplesNavigationSource(ITypeSource typeSource) : INavigationItemSource
{
    /// <inheritdoc/>
    public List<NavigationItemAttribute> GetItems()
    {
        return SampleList.Any(typeSource) ?
            [new NavigationLinkAttribute(10, SamplesNavigation.AllSamples, typeof(SamplesPage))] : [];
    }
}
