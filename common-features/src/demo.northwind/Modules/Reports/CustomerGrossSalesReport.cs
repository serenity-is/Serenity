using Serenity.Reporting;

namespace Serenity.Demo.Northwind;

[Report, RequiredPermission(PermissionKeys.General)]
[CategoryName("Northwind/Orders"), DisplayText("Customer Gross Sales")]
public class CustomerGrossSalesReport(ISqlConnections sqlConnections, ITextLocalizer localizer, IServiceProvider serviceProvider) : IReport, IDataOnlyReport
{
    [DisplayText("Start Date")]
    public DateTime? StartDate { get; set; }

    [DisplayText("End Date")]
    public DateTime? EndDate { get; set; }

    protected ISqlConnections SqlConnections { get; } = sqlConnections ?? throw new ArgumentNullException(nameof(sqlConnections));
    protected ITextLocalizer Localizer { get; } = localizer ?? throw new ArgumentNullException(nameof(localizer));
    protected IServiceProvider ServiceProvider { get; } = serviceProvider ?? throw new ArgumentNullException(nameof(serviceProvider));

    public object GetData()
    {
        using var connection = SqlConnections.NewFor<SalesByCategoryRow>();
        return CustomerGrossSalesQuery.List(connection, StartDate, EndDate).ConvertAll(x => new Item
        {
            CustomerId = x.CustomerId,
            ContactName = x.ContactName,
            ProductId = x.ProductId,
            ProductName = x.ProductName,
            GrossAmount = x.GrossAmount ?? 0
        });
    }

    public List<ReportColumn> GetColumnList()
    {
        return ReportColumnConverter.ObjectTypeToList(typeof(Item), ServiceProvider, Localizer);
    }

    [BasedOnRow(typeof(CustomerGrossSalesRow), CheckNames = true)]
    public class Item
    {
        public string? CustomerId { get; set; }
        public string? ContactName { get; set; }
        public int? ProductId { get; set; }
        public string? ProductName { get; set; }
        [CellDecorator(typeof(AmountDecorator))]
        public decimal GrossAmount { get; set; }
    }

    public class AmountDecorator : BaseCellDecorator
    {
        public override void Decorate()
        {
            var item = (Item)Item!;

            if (item.GrossAmount > 1000)
                Foreground = "#ff0000";
            else if (item.GrossAmount > 500)
                Foreground = "#ffa500";
        }
    }
}