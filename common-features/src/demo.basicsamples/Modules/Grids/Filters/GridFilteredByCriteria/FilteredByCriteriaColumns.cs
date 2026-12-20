using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples.Columns;

/// <summary>
/// The columns of the sample for filtering by criteria, with the ones that its criteria are about.
/// </summary>
[ColumnsScript("BasicSamples.FilteredByCriteria")]
[BasedOnRow(typeof(ProductRow), CheckNames = true)]
public class FilteredByCriteriaColumns
{
    [EditLink, Width(250)]
    public string? ProductName { get; set; }

    [Width(150)]
    public string? CategoryName { get; set; }

    [Width(120), AlignRight]
    public short UnitsInStock { get; set; }

    [AlignCenter, HeaderCssClass("align-center"), Width(110)]
    public bool Discontinued { get; set; }

    [Width(100), AlignRight, DisplayFormat("#,##0.00")]
    public decimal UnitPrice { get; set; }
}
