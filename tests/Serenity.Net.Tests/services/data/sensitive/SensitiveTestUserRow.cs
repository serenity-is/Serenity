namespace Serenity.Data;

[ConnectionKey("Default"), TableName("app.Members"), SensitiveTable]
public sealed class SensitiveTestUserRow : Row<SensitiveTestUserRow.RowFields>, IIdRow
{
    [IdProperty, PrimaryKey]
    public int? MemberId { get => fields.MemberId[this]; set => fields.MemberId[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field MemberId = null!;
    }
}
