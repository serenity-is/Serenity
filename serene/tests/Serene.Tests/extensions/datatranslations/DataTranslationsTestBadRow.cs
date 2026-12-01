using System.ComponentModel;

namespace Serenity.Extensions;

[ConnectionKey("Default"), Module("Test"), TableName("TestBads")]
[SharedLocalization]
public sealed class DataTranslationsTestBadRow : Row<DataTranslationsTestBadRow.RowFields>, IIdRow
{
    [IdProperty]
    public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

    [Localizable(true)]
    public int? Quantity { get => fields.Quantity[this]; set => fields.Quantity[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field Id = null!;
        public Int32Field Quantity = null!;
    }
}
