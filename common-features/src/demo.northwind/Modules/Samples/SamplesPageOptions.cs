namespace Serenity.Demo.Northwind;

/// <summary>
/// The options of the samples page.
/// </summary>
[ScriptInclude]
public class SamplesPageOptions
{
    /// <summary>The samples that the user can open, in the order of the menu.</summary>
    public List<SampleListItem> Samples { get; set; } = [];
}
