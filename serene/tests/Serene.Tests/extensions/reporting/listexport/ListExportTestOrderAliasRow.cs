namespace Serenity.Reporting;

[ConnectionKey("Default"), Module("Test"), TableName("[dbo].[Orders]")]
public sealed class ListExportTestOrderAliasRow : Row<ListExportTestOrderAliasRow.RowFields>, IIdRow
{
    [IdProperty, PrimaryKey]
    public int? OrderId { get => fields.OrderId[this]; set => fields.OrderId[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field OrderId = null!;
    }
}
