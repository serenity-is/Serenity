namespace Serenity.Demo.Northwind;

/// <summary>
/// A sample in the samples page.
/// </summary>
[ScriptInclude]
public class SampleListItem
{
    /// <summary>The title of the sample, in the language of the user.</summary>
    public string? Title { get; set; }

    /// <summary>The title of the menu that the sample is in, in the language of the user.</summary>
    public string? Topic { get; set; }

    /// <summary>What the sample shows.</summary>
    public string? Description { get; set; }

    /// <summary>The address of the sample.</summary>
    public string? Url { get; set; }

    /// <summary>The version that the sample was added in, if it is known.</summary>
    public string? Since { get; set; }

    /// <summary>Whether the sample was added recently.</summary>
    public bool IsNew { get; set; }

    /// <summary>The edition that the sample is only available in, if any.</summary>
    public string? Edition { get; set; }

    /// <summary>The samples in the tabs of the page, if it has tabs.</summary>
    public List<SampleTabItem>? Tabs { get; set; }
}
