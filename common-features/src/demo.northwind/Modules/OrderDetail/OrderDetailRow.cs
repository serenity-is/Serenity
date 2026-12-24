namespace Serenity.Demo.Northwind;

[NorthwindConnection, NorthwindModule, TableName("[OrderDetails]")]
[DisplayText("Order Details"), InstanceName("Order Detail")]
[ReadPermission(PermissionKeys.General)]
[ModifyPermission(PermissionKeys.General)]
[DataAuditLog, AuditLabel(nameof(ProductID))]
[AIAssistantData(Description = "The products of the orders, a record for each product of an order.")]
public sealed class OrderDetailRow : Row<OrderDetailRow.RowFields>, IIdRow
{
    const string jOrder = nameof(jOrder);
    const string jProduct = nameof(jProduct);

    [DisplayText("ID"), Identity, IdProperty]
    public int? DetailID { get => fields.DetailID[this]; set => fields.DetailID[this] = value; }

    [DisplayText("Order Id"), PrimaryKey, ForeignKey(typeof(OrderRow)), LeftJoin(jOrder), Updatable(false), AIAssistantInclude]
    public int? OrderID { get => fields.OrderID[this]; set => fields.OrderID[this] = value; }

    [DisplayText("Product"), PrimaryKey, NotNull, ForeignKey(typeof(ProductRow)), LeftJoin(jProduct)]
    [ServiceLookupEditor(typeof(ProductRow)), AIAssistantInclude]
    public int? ProductID { get => fields.ProductID[this]; set => fields.ProductID[this] = value; }

    // the line total is a decimal, and SQL Server multiplies all three for the sales by category as money, so the lists of everyone
    // fail for a price or a discount that is too large for them
    [DisplayText("Unit Price"), Scale(4), NotNull, AlignRight, DisplayFormat("#,##0.00"), AIAssistantInclude]
    [ValidateRange(0.0, 100_000.0)]
    public decimal? UnitPrice { get => fields.UnitPrice[this]; set => fields.UnitPrice[this] = value; }

    [DisplayText("Quantity"), NotNull, DefaultValue(1), AlignRight, AIAssistantInclude]
    public short? Quantity { get => fields.Quantity[this]; set => fields.Quantity[this] = value; }

    [DisplayText("Discount"), NotNull, DefaultValue(0), AlignRight, DisplayFormat("#,##0.00"), ValidateRange(0.0, 10_000.0)]
    [AIAssistantInclude(Description = "An amount, not a percentage.")]
    public float? Discount { get => fields.Discount[this]; set => fields.Discount[this] = value; }

    [DisplayText("Line Total"), Expression("(T0.[UnitPrice] * T0.[Quantity] - T0.[Discount])")]
    [Expression("(T0.[UnitPrice]::numeric * T0.[Quantity]::numeric - T0.[Discount]::numeric)", Dialect = nameof(ServerType.Postgres))]
    [AlignRight, DisplayFormat("#,##0.00"), MinSelectLevel(SelectLevel.List)]
    [AIAssistantInclude(Description = "UnitPrice * Quantity - Discount.")]
    public decimal? LineTotal { get => fields.LineTotal[this]; set => fields.LineTotal[this] = value; }

    [DisplayText("Customer"), Origin(jOrder, nameof(OrderRow.CustomerID)), AIAssistantInclude]
    public string? OrderCustomerID { get => fields.OrderCustomerID[this]; set => fields.OrderCustomerID[this] = value; }

    [Origin(jOrder, nameof(OrderRow.CustomerCountry)), DisplayText("Customer Country"), AIAssistantInclude]
    public string? OrderCustomerCountry { get => fields.OrderCustomerCountry[this]; set => fields.OrderCustomerCountry[this] = value; }

    [DisplayText("Employee"), Origin(jOrder, nameof(OrderRow.EmployeeID))]
    public int? OrderEmployeeID { get => fields.OrderEmployeeID[this]; set => fields.OrderEmployeeID[this] = value; }

    [DisplayText("Order Date"), Origin(jOrder, nameof(OrderRow.OrderDate)), AIAssistantInclude]
    public DateTime? OrderDate { get => fields.OrderDate[this]; set => fields.OrderDate[this] = value; }

    [Origin(jProduct, nameof(ProductRow.ProductName)), MinSelectLevel(SelectLevel.List), QuickSearch, AIAssistantInclude]
    public string? ProductName { get => fields.ProductName[this]; set => fields.ProductName[this] = value; }

    [Origin(jProduct, nameof(ProductRow.CategoryName)), DisplayText("Category"), AIAssistantInclude]
    public string? ProductCategoryName { get => fields.ProductCategoryName[this]; set => fields.ProductCategoryName[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field DetailID = null!;
        public Int32Field OrderID = null!;
        public Int32Field ProductID = null!;
        public DecimalField UnitPrice = null!;
        public Int16Field Quantity = null!;
        public SingleField Discount = null!;

        public StringField OrderCustomerID = null!;
        public StringField OrderCustomerCountry = null!;

        public Int32Field OrderEmployeeID = null!;
        public DateTimeField OrderDate = null!;

        public StringField ProductName = null!;
        public StringField ProductCategoryName = null!;

        public DecimalField LineTotal = null!;
    }
}