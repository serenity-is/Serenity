using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples.Columns;

/// <summary>
/// The columns of the sample for grouping and summaries in code.
/// </summary>
[ColumnsScript("BasicSamples.GroupingAndSummaries")]
[BasedOnRow(typeof(ProductRow), CheckNames = true)]
public class GroupingAndSummariesColumns
{
    [EditLink, Width(220)]
    public string? ProductName { get; set; }

    [Width(130)]
    public string? CategoryName { get; set; }

    [Width(230)]
    public string? SupplierCompanyName { get; set; }

    [Width(110), AlignRight, DisplayFormat("#,##0.00")]
    public decimal UnitPrice { get; set; }

    [Width(110), AlignRight]
    public short UnitsInStock { get; set; }

    [Width(110), AlignRight]
    public short UnitsOnOrder { get; set; }

    [Width(110), AlignRight]
    public short ReorderLevel { get; set; }
}
