using System.ComponentModel;

namespace Serenity.Extensions;

[ConnectionKey("Default"), Module("Test"), TableName("TestGuids")]
[SharedLocalization]
[ReadPermission(SpecialPermissionKeys.Public)]
[ModifyPermission(SpecialPermissionKeys.Public)]
public sealed class DataTranslationsTestGuidRow : Row<DataTranslationsTestGuidRow.RowFields>, IIdRow, INameRow
{
    [IdProperty]
    public Guid? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

    [Localizable(true), NameProperty]
    public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public GuidField Id = null!;
        public StringField Name = null!;
    }
}
