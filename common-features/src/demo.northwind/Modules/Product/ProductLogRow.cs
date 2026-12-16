namespace Serenity.Demo.Northwind;

[NorthwindConnection, NorthwindModule, TableName("ProductLog")]
[ReadPermission(PermissionKeys.General)]
[ModifyPermission(PermissionKeys.General)]
public sealed class ProductLogRow : Row<ProductLogRow.RowFields>, ICaptureLogRow
{
    [DisplayText("Product Log ID"), Identity, IdProperty]
    public long? ProductLogID { get => fields.ProductLogID[this]; set => fields.ProductLogID[this] = value; }

    [DisplayText("Operation Type")]
    public CaptureOperationType? OperationType { get => fields.OperationType[this]; set => fields.OperationType[this] = value; }


    [DisplayText("Changed By"), UserIdFieldType]
    public object? ChangingUserId { get => fields.ChangingUserId.AsObject(this); set => fields.ChangingUserId.AsObject(this, value); }

    [DisplayText("Valid From"), DateTimeKind(DateTimeKind.Utc)]
    public DateTime? ValidFrom { get => fields.ValidFrom[this]; set => fields.ValidFrom[this] = value; }

    [DisplayText("Valid Until"), DateTimeKind(DateTimeKind.Utc)]
    public DateTime? ValidUntil { get => fields.ValidUntil[this]; set => fields.ValidUntil[this] = value; }

    [DisplayText("Product ID"), NotNull]
    public int? ProductID { get => fields.ProductID[this]; set => fields.ProductID[this] = value; }

    [DisplayText("Product Name"), Size(40)]
    public string? ProductName { get => fields.ProductName[this]; set => fields.ProductName[this] = value; }

    [DisplayText("Product Image"), Size(100)]
    public string? ProductImage { get => fields.ProductImage[this]; set => fields.ProductImage[this] = value; }

    public bool? Discontinued { get => fields.Discontinued[this]; set => fields.Discontinued[this] = value; }

    [DisplayText("Supplier ID")]
    public int? SupplierID { get => fields.SupplierID[this]; set => fields.SupplierID[this] = value; }

    [DisplayText("Category ID")]
    public int? CategoryID { get => fields.CategoryID[this]; set => fields.CategoryID[this] = value; }

    [DisplayText("Quantity per Unit")]
    public string? QuantityPerUnit { get => fields.QuantityPerUnit[this]; set => fields.QuantityPerUnit[this] = value; }

    [DisplayText("Unit Price"), Scale(4)]
    public decimal? UnitPrice { get => fields.UnitPrice[this]; set => fields.UnitPrice[this] = value; }

    [DisplayText("Units in Stock")]
    public short? UnitsInStock { get => fields.UnitsInStock[this]; set => fields.UnitsInStock[this] = value; }

    [DisplayText("Units on Order")]
    public short? UnitsOnOrder { get => fields.UnitsOnOrder[this]; set => fields.UnitsOnOrder[this] = value; }

    [DisplayText("Reorder Level")]
    public short? ReorderLevel { get => fields.ReorderLevel[this]; set => fields.ReorderLevel[this] = value; }

    EnumField<CaptureOperationType> ICaptureLogRow.OperationTypeField => fields.OperationType;
    Field ICaptureLogRow.ChangingUserIdField => fields.ChangingUserId;
    DateTimeField ICaptureLogRow.ValidFromField => fields.ValidFrom;
    DateTimeField ICaptureLogRow.ValidUntilField => fields.ValidUntil;

    public class RowFields : RowFieldsBase
    {
        public Int64Field ProductLogID = null!;
        public EnumField<CaptureOperationType> OperationType = null!;
        public Field ChangingUserId = null!;
        public DateTimeField ValidFrom = null!;
        public DateTimeField ValidUntil = null!;

        public Int32Field ProductID = null!;
        public StringField ProductName = null!;
        public StringField ProductImage = null!;
        public BooleanField Discontinued = null!;
        public Int32Field SupplierID = null!;
        public Int32Field CategoryID = null!;
        public StringField QuantityPerUnit = null!;
        public DecimalField UnitPrice = null!;
        public Int16Field UnitsInStock = null!;
        public Int16Field UnitsOnOrder = null!;
        public Int16Field ReorderLevel = null!;
    }
}