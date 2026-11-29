namespace Serenity.Extensions;

[ConnectionKey("Default"), Module("Test"), TableName("TestCategories")]
[LocalizationRow(typeof(DataTranslationsTestCategoryLangRow), LocalizeListByDefault = true)]
[ReadPermission(SpecialPermissionKeys.Public)]
public sealed class DataTranslationsTestCategoryRow : Row<DataTranslationsTestCategoryRow.RowFields>, IIdRow, INameRow
{
    [IdProperty, Identity]
    public int? CategoryId { get => fields.CategoryId[this]; set => fields.CategoryId[this] = value; }

    [NameProperty]
    public string? CategoryName { get => fields.CategoryName[this]; set => fields.CategoryName[this] = value; }

    public string? Description { get => fields.Description[this]; set => fields.Description[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field CategoryId = null!;
        public StringField CategoryName = null!;
        public StringField Description = null!;
    }
}
