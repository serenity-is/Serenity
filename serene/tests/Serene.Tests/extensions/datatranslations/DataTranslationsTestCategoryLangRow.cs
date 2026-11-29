namespace Serenity.Extensions;

[ConnectionKey("Default"), Module("Test"), TableName("TestCategoryLangs")]
[ReadPermission(SpecialPermissionKeys.Public)]
public sealed class DataTranslationsTestCategoryLangRow : Row<DataTranslationsTestCategoryLangRow.RowFields>, IIdRow, ILocalizationRow
{
    [IdProperty, Identity]
    public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

    public int? CategoryId { get => fields.CategoryId[this]; set => fields.CategoryId[this] = value; }

    public string? LanguageId { get => fields.LanguageId[this]; set => fields.LanguageId[this] = value; }

    public string? CategoryName { get => fields.CategoryName[this]; set => fields.CategoryName[this] = value; }

    public string? Description { get => fields.Description[this]; set => fields.Description[this] = value; }

    public StringField CultureIdField => fields.LanguageId;

    public class RowFields : RowFieldsBase
    {
        public Int32Field Id = null!;
        public Int32Field CategoryId = null!;
        public StringField LanguageId = null!;
        public StringField CategoryName = null!;
        public StringField Description = null!;
    }
}
