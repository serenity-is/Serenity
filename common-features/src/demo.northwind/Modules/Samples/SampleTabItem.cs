namespace Serenity.Demo.Northwind;

/// <summary>
/// A sample that is a tab of a page.
/// </summary>
[ScriptInclude]
public class SampleTabItem
{
    /// <summary>The title of the tab, in the language of the user.</summary>
    public string? Title { get; set; }

    /// <summary>What the sample shows.</summary>
    public string? Description { get; set; }

    /// <summary>The address of the sample.</summary>
    public string? Url { get; set; }

    /// <summary>The version that the sample was added in, if it is known.</summary>
    public string? Since { get; set; }

    /// <summary>Whether the sample was added recently.</summary>
    public bool IsNew { get; set; }

    /// <summary>The edition that the sample is only available in, if the others of the page are not.</summary>
    public string? Edition { get; set; }
}
