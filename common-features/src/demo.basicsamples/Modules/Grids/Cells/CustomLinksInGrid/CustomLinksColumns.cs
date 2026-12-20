using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples.Columns;

/// <summary>
/// The columns of the custom links sample, whose links are made by its grid.
/// </summary>
[ColumnsScript("BasicSamples.CustomLinks")]
[BasedOnRow(typeof(OrderRow), CheckNames = true)]
public class CustomLinksColumns
{
    [EditLink, AlignRight, SortOrder(1, descending: true), Width(80)]
    public string? OrderID { get; set; }

    [Width(230)]
    public string? CustomerCompanyName { get; set; }

    [Width(120)]
    public DateTime? OrderDate { get; set; }

    [Width(170)]
    public string? EmployeeFullName { get; set; }

    // the links of the country set this filter
    [Width(140), QuickFilter, AsyncLookupEditor(typeof(Northwind.Lookups.OrderShipCountryLookup))]
    public string? ShipCountry { get; set; }
}
