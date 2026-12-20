using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples.Columns;

/// <summary>
/// The columns of the row selection sample.
/// </summary>
[ColumnsScript("BasicSamples.RowSelection")]
[BasedOnRow(typeof(SupplierRow), CheckNames = true)]
public class RowSelectionSampleColumns
{
    [EditLink, Width(260)]
    public string? CompanyName { get; set; }

    [Width(170)]
    public string? ContactName { get; set; }

    [Width(140)]
    public string? Phone { get; set; }

    [Width(130)]
    public string? Country { get; set; }

    [Width(130)]
    public string? City { get; set; }
}
