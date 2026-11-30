namespace Serenity.Extensions;

[ConnectionKey("Default"), Module("Test"), TableName("Orders")]
[ReadPermission("Test:Orders")]
public sealed class EntityLinkTestOrderRow : Row<EntityLinkTestOrderRow.RowFields>, IIdRow
{
    [IdProperty, PrimaryKey]
    public int? OrderId { get => fields.OrderId[this]; set => fields.OrderId[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field OrderId = null!;
    }
}
