using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples.Columns;

/// <summary>
/// The columns of the sample for the initial values of quick filters, which has three of them.
/// </summary>
[ColumnsScript("BasicSamples.InitialFilters")]
[BasedOnRow(typeof(OrderRow), CheckNames = true)]
public class InitialFiltersColumns
{
    [EditLink, AlignRight, SortOrder(1, descending: true), Width(80)]
    public string? OrderID { get; set; }

    [Width(230)]
    public string? CustomerCompanyName { get; set; }

    [Width(120), QuickFilter]
    public DateTime? OrderDate { get; set; }

    [FilterOnly, QuickFilter]
    public OrderShippingState ShippingState { get; set; }

    [Width(120)]
    public DateTime? ShippedDate { get; set; }

    [Width(150), ShipperFormatter, QuickFilter(Multiple = true)]
    public string? ShipViaCompanyName { get; set; }
}
