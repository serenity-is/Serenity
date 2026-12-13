import { proxyTexts } from "@serenity-is/corelib";

export const NorthwindDbTexts: {
    asKey(): typeof NorthwindDbTexts;
    asTry(): typeof NorthwindDbTexts;
    Category: {
        asKey(): typeof NorthwindDbTexts.Category;
        asTry(): typeof NorthwindDbTexts.Category;
        readonly CategoryID: string;
        readonly CategoryName: string;
        readonly Description: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly PicturePath: string;
    };
    CategoryLang: {
        asKey(): typeof NorthwindDbTexts.CategoryLang;
        asTry(): typeof NorthwindDbTexts.CategoryLang;
        readonly CategoryId: string;
        readonly CategoryName: string;
        readonly Description: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Id: string;
        readonly LanguageId: string;
    };
    Customer: {
        asKey(): typeof NorthwindDbTexts.Customer;
        asTry(): typeof NorthwindDbTexts.Customer;
        readonly Address: string;
        readonly City: string;
        readonly CompanyName: string;
        readonly ContactName: string;
        readonly ContactTitle: string;
        readonly Country: string;
        readonly CustomerID: string;
        readonly Email: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Fax: string;
        readonly LastContactDate: string;
        readonly LastContactedBy: string;
        readonly NoteList: string;
        readonly Phone: string;
        readonly PostalCode: string;
        readonly Region: string;
        readonly Representatives: string;
        readonly SendBulletin: string;
    };
    CustomerCustomerDemo: {
        asKey(): typeof NorthwindDbTexts.CustomerCustomerDemo;
        asTry(): typeof NorthwindDbTexts.CustomerCustomerDemo;
        readonly CustomerCompanyName: string;
        readonly CustomerID: string;
        readonly CustomerTypeID: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly ID: string;
    };
    CustomerDemographic: {
        asKey(): typeof NorthwindDbTexts.CustomerDemographic;
        asTry(): typeof NorthwindDbTexts.CustomerDemographic;
        readonly CustomerDesc: string;
        readonly CustomerTypeID: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly ID: string;
    };
    CustomerDetails: {
        asKey(): typeof NorthwindDbTexts.CustomerDetails;
        asTry(): typeof NorthwindDbTexts.CustomerDetails;
        readonly CustomerID: string;
        readonly Email: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly LastContactDate: string;
        readonly LastContactedBy: string;
        readonly LastContactedByFullName: string;
        readonly SendBulletin: string;
    };
    CustomerGrossSales: {
        asKey(): typeof NorthwindDbTexts.CustomerGrossSales;
        asTry(): typeof NorthwindDbTexts.CustomerGrossSales;
        readonly ContactName: string;
        readonly CustomerId: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly GrossAmount: string;
        readonly ProductId: string;
        readonly ProductName: string;
    };
    CustomerRepresentatives: {
        asKey(): typeof NorthwindDbTexts.CustomerRepresentatives;
        asTry(): typeof NorthwindDbTexts.CustomerRepresentatives;
        readonly CustomerId: string;
        readonly EmployeeId: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly RepresentativeId: string;
    };
    Employee: {
        asKey(): typeof NorthwindDbTexts.Employee;
        asTry(): typeof NorthwindDbTexts.Employee;
        readonly Address: string;
        readonly BirthDate: string;
        readonly City: string;
        readonly Country: string;
        readonly EmployeeID: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Extension: string;
        readonly FirstName: string;
        readonly FullName: string;
        readonly Gender: string;
        readonly HireDate: string;
        readonly HomePhone: string;
        readonly LastName: string;
        readonly Notes: string;
        readonly Photo: string;
        readonly PhotoPath: string;
        readonly PostalCode: string;
        readonly Region: string;
        readonly ReportsTo: string;
        readonly ReportsToFullName: string;
        readonly Title: string;
        readonly TitleOfCourtesy: string;
    };
    EmployeeTerritory: {
        asKey(): typeof NorthwindDbTexts.EmployeeTerritory;
        asTry(): typeof NorthwindDbTexts.EmployeeTerritory;
        readonly EmployeeFullName: string;
        readonly EmployeeID: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly TerritoryDescription: string;
        readonly TerritoryID: string;
    };
    Note: {
        asKey(): typeof NorthwindDbTexts.Note;
        asTry(): typeof NorthwindDbTexts.Note;
        readonly EntityId: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly EntityType: string;
        readonly InsertDate: string;
        readonly InsertUserDisplayName: string;
        readonly InsertUserId: string;
        readonly NoteId: string;
        readonly Text: string;
    };
    Order: {
        asKey(): typeof NorthwindDbTexts.Order;
        asTry(): typeof NorthwindDbTexts.Order;
        readonly CustomerCity: string;
        readonly CustomerCompanyName: string;
        readonly CustomerContactName: string;
        readonly CustomerContactTitle: string;
        readonly CustomerCountry: string;
        readonly CustomerFax: string;
        readonly CustomerID: string;
        readonly CustomerPhone: string;
        readonly CustomerRegion: string;
        readonly DetailList: string;
        readonly EmployeeFullName: string;
        readonly EmployeeGender: string;
        readonly EmployeeID: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Freight: string;
        readonly OrderDate: string;
        readonly OrderID: string;
        readonly RequiredDate: string;
        readonly ShipAddress: string;
        readonly ShipCity: string;
        readonly ShipCountry: string;
        readonly ShipName: string;
        readonly ShipPostalCode: string;
        readonly ShipRegion: string;
        readonly ShipVia: string;
        readonly ShipViaCompanyName: string;
        readonly ShippedDate: string;
        readonly ShippingState: string;
        readonly Total: string;
    };
    OrderDetail: {
        asKey(): typeof NorthwindDbTexts.OrderDetail;
        asTry(): typeof NorthwindDbTexts.OrderDetail;
        readonly DetailID: string;
        readonly Discount: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly LineTotal: string;
        readonly OrderCustomerCountry: string;
        readonly OrderCustomerID: string;
        readonly OrderDate: string;
        readonly OrderEmployeeID: string;
        readonly OrderID: string;
        readonly ProductCategoryName: string;
        readonly ProductID: string;
        readonly ProductName: string;
        readonly Quantity: string;
        readonly UnitPrice: string;
    };
    Product: {
        asKey(): typeof NorthwindDbTexts.Product;
        asTry(): typeof NorthwindDbTexts.Product;
        readonly CategoryID: string;
        readonly CategoryName: string;
        readonly Discontinued: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly ProductID: string;
        readonly ProductImage: string;
        readonly ProductName: string;
        readonly QuantityPerUnit: string;
        readonly ReorderLevel: string;
        readonly RowVersion: string;
        readonly SupplierCompanyName: string;
        readonly SupplierCountry: string;
        readonly SupplierID: string;
        readonly UnitPrice: string;
        readonly UnitsInStock: string;
        readonly UnitsOnOrder: string;
    };
    ProductLang: {
        asKey(): typeof NorthwindDbTexts.ProductLang;
        asTry(): typeof NorthwindDbTexts.ProductLang;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Id: string;
        readonly LanguageId: string;
        readonly ProductId: string;
        readonly ProductName: string;
    };
    ProductLog: {
        asKey(): typeof NorthwindDbTexts.ProductLog;
        asTry(): typeof NorthwindDbTexts.ProductLog;
        readonly CategoryID: string;
        readonly ChangingUserId: string;
        readonly Discontinued: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly OperationType: string;
        readonly ProductID: string;
        readonly ProductImage: string;
        readonly ProductLogID: string;
        readonly ProductName: string;
        readonly QuantityPerUnit: string;
        readonly ReorderLevel: string;
        readonly SupplierID: string;
        readonly UnitPrice: string;
        readonly UnitsInStock: string;
        readonly UnitsOnOrder: string;
        readonly ValidFrom: string;
        readonly ValidUntil: string;
    };
    Region: {
        asKey(): typeof NorthwindDbTexts.Region;
        asTry(): typeof NorthwindDbTexts.Region;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly RegionDescription: string;
        readonly RegionID: string;
    };
    SalesByCategory: {
        asKey(): typeof NorthwindDbTexts.SalesByCategory;
        asTry(): typeof NorthwindDbTexts.SalesByCategory;
        readonly CategoryId: string;
        readonly CategoryName: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly ProductName: string;
        readonly ProductSales: string;
    };
    Shipper: {
        asKey(): typeof NorthwindDbTexts.Shipper;
        asTry(): typeof NorthwindDbTexts.Shipper;
        readonly CompanyName: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Phone: string;
        readonly ShipperID: string;
    };
    Supplier: {
        asKey(): typeof NorthwindDbTexts.Supplier;
        asTry(): typeof NorthwindDbTexts.Supplier;
        readonly Address: string;
        readonly City: string;
        readonly CompanyName: string;
        readonly ContactName: string;
        readonly ContactTitle: string;
        readonly Country: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Fax: string;
        readonly HomePage: string;
        readonly Phone: string;
        readonly PostalCode: string;
        readonly Region: string;
        readonly SupplierID: string;
    };
    Territory: {
        asKey(): typeof NorthwindDbTexts.Territory;
        asTry(): typeof NorthwindDbTexts.Territory;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly RegionDescription: string;
        readonly RegionID: string;
        readonly TerritoryDescription: string;
        readonly TerritoryID: string;
    };
} = /*#__PURE__*/ proxyTexts({}, 'Db.Northwind.', {
    Category: {},
    CategoryLang: {},
    Customer: {},
    CustomerCustomerDemo: {},
    CustomerDemographic: {},
    CustomerDetails: {},
    CustomerGrossSales: {},
    CustomerRepresentatives: {},
    Employee: {},
    EmployeeTerritory: {},
    Note: {},
    Order: {},
    OrderDetail: {},
    Product: {},
    ProductLang: {},
    ProductLog: {},
    Region: {},
    SalesByCategory: {},
    Shipper: {},
    Supplier: {},
    Territory: {}
}) as any;