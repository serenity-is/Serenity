namespace Serenity.Demo.Northwind.Columns;

[ColumnsScript("Northwind.Product")]
[BasedOnRow(typeof(ProductRow), CheckNames = true)]
public class ProductColumns
{
    [EditLink, DisplayText(TextKey = "Db.Shared.RecordId"), AlignRight]
    public string? ProductID { get; set; }
    [EditLink, Width(250)]
    public string? ProductName { get; set; }
    // a check mark would look like something good
    [CheckboxFormatter(TrueIcon = "fa-ban text-muted", TrueText = "Db.Northwind.Product.Discontinued", FalseIcon = "")]
    [QuickFilter, AlignCenter, HeaderCssClass("align-center")]
    public bool Discontinued { get; set; }
    [EditLink(ItemType = "Demo.Northwind.Supplier"), QuickFilter]
    public string? SupplierCompanyName { get; set; }
    [EditLink(ItemType = "Demo.Northwind.Category"), Width(150), QuickFilter(Multiple = true)]
    public string? CategoryName { get; set; }
    [Width(130)]
    public string? QuantityPerUnit { get; set; }
    [Width(80), AlignRight]
    public decimal UnitPrice { get; set; }
    [Width(80), AlignRight]
    public short UnitsInStock { get; set; }
    [Width(80), AlignRight]
    public short UnitsOnOrder { get; set; }
    [Width(80), AlignRight]
    public short ReorderLevel { get; set; }
}