namespace Serenity.Demo.Northwind;

[NorthwindConnection, NorthwindModule, TableName("Orders")]
// the totals of the orders from their details, as a join instead of a subquery in the expression of Total, so
// that the total can be aggregated, e.g. summed in the footer of a grid, which SQL Server does not allow for a
// subquery; the cast gives the same type in every dialect
[LeftJoin("jTotal", "(SELECT d.[OrderID], CAST(SUM(d.[UnitPrice] * d.[Quantity] * (1 - d.[Discount])) AS DECIMAL(19, 2)) AS [Total] " +
    "FROM [OrderDetails] d GROUP BY d.[OrderID])", "jTotal.[OrderID] = T0.[OrderID]")]
// PostgreSQL has no operators between money, which is the type of the price, and the other number types
[LeftJoin("jTotal", "(SELECT d.[OrderID], CAST(SUM(d.[UnitPrice]::numeric * d.[Quantity]::numeric * (1 - d.[Discount]::numeric)) AS DECIMAL(19, 2)) AS [Total] " +
    "FROM [OrderDetails] d GROUP BY d.[OrderID])", "jTotal.[OrderID] = T0.[OrderID]", ServerType.Postgres)]
[DisplayText("Orders"), InstanceName("Order")]
[ReadPermission(PermissionKeys.General)]
[ModifyPermission(PermissionKeys.General)]
[DataAuditLog, EntityNotes]
[GlobalSearch(DisplayFields = [nameof(CustomerCompanyName), nameof(OrderDate), nameof(ShippingState)], ValueField = nameof(Total))]
[AIAssistantData(Description = "An order is late when it was shipped after its required date, or is not shipped and its " +
    "required date has passed.")]
public sealed class OrderRow : Row<OrderRow.RowFields>, IIdRow, INameRow
{
    const string jCustomer = nameof(jCustomer);
    const string jEmployee = nameof(jEmployee);
    const string jShipVia = nameof(jShipVia);
    const string jTotal = nameof(jTotal);

    // an order is known by its number, e.g. in the title of its dialog and in the audit log, not by its customer
    [DisplayText("Order ID"), NotNull, Identity, QuickSearch, IdProperty, NameProperty]
    public int? OrderID { get => fields.OrderID[this]; set => fields.OrderID[this] = value; }

    [DisplayText("Customer"), Size(5), NotNull]
    [ForeignKey(typeof(CustomerRow), nameof(CustomerRow.CustomerID)), LeftJoin(jCustomer), AIAssistantInclude]
    public string? CustomerID { get => fields.CustomerID[this]; set => fields.CustomerID[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.CompanyName)), DisplayText("Customer"), QuickSearch, AIAssistantInclude]
    public string? CustomerCompanyName { get => fields.CustomerCompanyName[this]; set => fields.CustomerCompanyName[this] = value; }

    [DisplayText("Employee"), ForeignKey(typeof(EmployeeRow)), LeftJoin(jEmployee)]
    [TextualField(nameof(EmployeeFullName))]
    public int? EmployeeID { get => fields.EmployeeID[this]; set => fields.EmployeeID[this] = value; }

    [DisplayText("Employee"), Origin(jEmployee, nameof(EmployeeRow.FullName)), AIAssistantInclude]
    public string? EmployeeFullName { get => fields.EmployeeFullName[this]; set => fields.EmployeeFullName[this] = value; }

    [Origin(jEmployee, nameof(EmployeeRow.Gender))]
    public Gender? EmployeeGender { get => fields.EmployeeGender[this]; set => fields.EmployeeGender[this] = value; }

    [DisplayText("Order Date"), NotNull, AIAssistantInclude]
    public DateTime? OrderDate { get => fields.OrderDate[this]; set => fields.OrderDate[this] = value; }

    [DisplayText("Required Date"), AIAssistantInclude]
    public DateTime? RequiredDate { get => fields.RequiredDate[this]; set => fields.RequiredDate[this] = value; }

    [DisplayText("Shipped Date"), AIAssistantInclude]
    public DateTime? ShippedDate { get => fields.ShippedDate[this]; set => fields.ShippedDate[this] = value; }

    [DisplayText("Shipping Status"), Case($"T0.[{nameof(ShippedDate)}] IS NULL",
        (int)OrderShippingState.NotShipped, (int)OrderShippingState.Shipped), AIAssistantInclude]
    public OrderShippingState? ShippingState { get => fields.ShippingState[this]; set => fields.ShippingState[this] = value; }

    [DisplayText("Total"), DisplayFormat("#,##0.00"), AlignRight]
    [Expression($"{jTotal}.[Total]"), AIAssistantInclude(Description = "The amount of the order, without the freight.")]
    public decimal? Total { get => fields.Total[this]; set => fields.Total[this] = value; }

    [DisplayText("Shipper"), ForeignKey(typeof(ShipperRow)), LeftJoin(jShipVia)]
    public int? ShipVia { get => fields.ShipVia[this]; set => fields.ShipVia[this] = value; }

    [DisplayText("Shipping Cost"), Scale(4), DisplayFormat("#,##0.####"), AlignRight, AIAssistantInclude, ValidateRange(0.0, 100_000.0)]
    public decimal? Freight { get => fields.Freight[this]; set => fields.Freight[this] = value; }

    [DisplayText("Recipient Name"), Size(40)]
    public string? ShipName { get => fields.ShipName[this]; set => fields.ShipName[this] = value; }

    [DisplayText("Ship Address"), Size(60)]
    public string? ShipAddress { get => fields.ShipAddress[this]; set => fields.ShipAddress[this] = value; }

    [DisplayText("Ship City"), Size(15), AIAssistantInclude]
    public string? ShipCity { get => fields.ShipCity[this]; set => fields.ShipCity[this] = value; }

    [DisplayText("Ship Region"), Size(15)]
    public string? ShipRegion { get => fields.ShipRegion[this]; set => fields.ShipRegion[this] = value; }

    [DisplayText("Ship Postal Code"), Size(10)]
    public string? ShipPostalCode { get => fields.ShipPostalCode[this]; set => fields.ShipPostalCode[this] = value; }

    [DisplayText("Ship Country"), Size(15), AIAssistantInclude]
    public string? ShipCountry { get => fields.ShipCountry[this]; set => fields.ShipCountry[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.ContactName))]
    public string? CustomerContactName { get => fields.CustomerContactName[this]; set => fields.CustomerContactName[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.ContactTitle))]
    public string? CustomerContactTitle { get => fields.CustomerContactTitle[this]; set => fields.CustomerContactTitle[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.City))]
    public string? CustomerCity { get => fields.CustomerCity[this]; set => fields.CustomerCity[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.Region))]
    public string? CustomerRegion { get => fields.CustomerRegion[this]; set => fields.CustomerRegion[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.Country)), AIAssistantInclude]
    public string? CustomerCountry { get => fields.CustomerCountry[this]; set => fields.CustomerCountry[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.Phone))]
    public string? CustomerPhone { get => fields.CustomerPhone[this]; set => fields.CustomerPhone[this] = value; }

    [Origin(jCustomer, nameof(CustomerRow.Fax))]
    public string? CustomerFax { get => fields.CustomerFax[this]; set => fields.CustomerFax[this] = value; }

    [Origin(jShipVia, nameof(ShipperRow.CompanyName)), DisplayText("Shipper"), AIAssistantInclude]
    public string? ShipViaCompanyName { get => fields.ShipViaCompanyName[this]; set => fields.ShipViaCompanyName[this] = value; }

    [DisplayText("Details"), MasterDetailRelation(foreignKey: nameof(OrderDetailRow.OrderID)), NotMapped]
    [MinSelectLevel(SelectLevel.Explicit)] // set SelectLevel to explict to use connected mode for details while editing an order
    public List<OrderDetailRow>? DetailList { get => fields.DetailList[this]; set => fields.DetailList[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field OrderID = null!;
        public StringField CustomerID = null!;
        public Int32Field EmployeeID = null!;
        public DateTimeField OrderDate = null!;
        public DateTimeField RequiredDate = null!;
        public DateTimeField ShippedDate = null!;
        public Int32Field ShipVia = null!;
        public DecimalField Freight = null!;
        public StringField ShipName = null!;
        public StringField ShipAddress = null!;
        public StringField ShipCity = null!;
        public StringField ShipRegion = null!;
        public StringField ShipPostalCode = null!;
        public StringField ShipCountry = null!;

        public StringField CustomerCompanyName = null!;
        public StringField CustomerContactName = null!;
        public StringField CustomerContactTitle = null!;
        public StringField CustomerCity = null!;
        public StringField CustomerRegion = null!;
        public StringField CustomerCountry = null!;
        public StringField CustomerPhone = null!;
        public StringField CustomerFax = null!;

        public StringField EmployeeFullName = null!;
        public EnumField<Gender> EmployeeGender = null!;

        public StringField ShipViaCompanyName = null!;

        public EnumField<OrderShippingState> ShippingState = null!;
        public DecimalField Total = null!;
        public RowListField<OrderDetailRow> DetailList = null!;
    }
}