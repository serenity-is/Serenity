using System.ComponentModel;

namespace Serenity.Extensions;

[ConnectionKey("Other"), Module("Test"), TableName("TestCodes")]
[SharedLocalization]
[ReadPermission(SpecialPermissionKeys.Public)]
[ModifyPermission(SpecialPermissionKeys.Public)]
public sealed class DataTranslationsTestCodeRow : Row<DataTranslationsTestCodeRow.RowFields>, IIdRow
{
    [IdProperty]
    public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

    [Localizable(true)]
    public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public StringField Code = null!;
        public StringField Name = null!;
    }
}
