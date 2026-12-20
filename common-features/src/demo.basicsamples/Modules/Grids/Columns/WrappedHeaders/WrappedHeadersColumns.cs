using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples.Columns;

/// <summary>
/// The columns of the multiline column headers sample, with titles that are longer than their columns.
/// </summary>
[ColumnsScript("BasicSamples.WrappedHeaders")]
[BasedOnRow(typeof(OrderRow), CheckNames = true)]
public class WrappedHeadersColumns
{
    [EditLink, DisplayText("Number of the Order"), AlignRight, SortOrder(1, descending: true), Width(90)]
    public string? OrderID { get; set; }

    [DisplayText("Company Name of the Customer"), Width(220)]
    public string? CustomerCompanyName { get; set; }

    [DisplayText("Date the Customer Gave the Order"), Width(120)]
    public DateTime? OrderDate { get; set; }

    [DisplayText("Date the Customer Needs the Order"), Width(120)]
    public DateTime? RequiredDate { get; set; }

    [DisplayText("Date the Order Left the Warehouse"), Width(120)]
    public DateTime? ShippedDate { get; set; }

    [DisplayText("Cost of Sending the Order"), AlignRight, Width(110), DisplayFormat("#,##0.00")]
    public decimal? Freight { get; set; }
}
