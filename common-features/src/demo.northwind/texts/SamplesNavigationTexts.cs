namespace Serenity.Demo.Northwind;

/// <summary>
/// The text of the link of the samples page, which is added by <see cref="SamplesNavigationSource"/> and not by an
/// assembly attribute, whose texts are registered by themselves.
/// </summary>
[NestedLocalTexts(Prefix = "Navigation.Samples/")]
public static class SamplesNavigationTexts
{
    /// <summary>The link of the samples page.</summary>
    public static readonly LocalText All = "All Samples";
}
