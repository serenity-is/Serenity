using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples.Columns;

/// <summary>
/// The columns of the inline action buttons sample. The ones of the buttons are added by its grid.
/// </summary>
[ColumnsScript("BasicSamples.InlineActionButtons")]
[BasedOnRow(typeof(CustomerRow), CheckNames = true)]
public class InlineActionButtonsColumns
{
    [EditLink, Width(250)]
    public string? CompanyName { get; set; }

    [Width(170)]
    public string? ContactName { get; set; }

    [Width(130)]
    public string? Country { get; set; }

    [Width(130)]
    public string? City { get; set; }

    [Width(140)]
    public string? Phone { get; set; }
}
