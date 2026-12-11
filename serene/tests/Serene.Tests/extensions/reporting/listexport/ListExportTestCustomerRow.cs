namespace Serenity.Reporting;

[ConnectionKey("Default"), Module("Test"), TableName("Customers")]
public sealed class ListExportTestCustomerRow : Row<ListExportTestCustomerRow.RowFields>, IIdRow
{
    [IdProperty, PrimaryKey]
    public int? CustomerId { get => fields.CustomerId[this]; set => fields.CustomerId[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field CustomerId = null!;
    }
}
