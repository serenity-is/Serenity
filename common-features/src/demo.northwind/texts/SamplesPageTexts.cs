namespace Serenity.Demo.Northwind;

/// <summary>
/// Texts of the samples page.
/// </summary>
[NestedLocalTexts(Prefix = "Pages.Samples.")]
public static class SamplesPageTexts
{
    /// <summary>The title of the page.</summary>
    public static readonly LocalText PageTitle = "Samples";
    /// <summary>The placeholder of the search box.</summary>
    public static readonly LocalText SearchPlaceholder = "Search samples...";
    /// <summary>The filter for the samples that were added recently, and their badge.</summary>
    public static readonly LocalText New = "New";
    /// <summary>The filter for all samples.</summary>
    public static readonly LocalText All = "All";
    /// <summary>The hint of the badge of a new sample.</summary>
    public static readonly LocalText AddedIn = "Added in version {0}";
    /// <summary>Shown when no samples match the search.</summary>
    public static readonly LocalText NoMatch = "No samples match your search.";
}
