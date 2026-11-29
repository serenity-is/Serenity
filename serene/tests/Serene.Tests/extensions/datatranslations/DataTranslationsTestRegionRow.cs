using System.ComponentModel;

namespace Serenity.Extensions;

[ConnectionKey("Default"), Module("Test"), TableName("TestRegions")]
[SharedLocalization(LocalizeListByDefault = true)]
[ReadPermission(SpecialPermissionKeys.Public)]
[ModifyPermission(SpecialPermissionKeys.Public)]
public sealed class DataTranslationsTestRegionRow : Row<DataTranslationsTestRegionRow.RowFields>, IIdRow, INameRow
{
    [IdProperty, Identity]
    public int? RegionId { get => fields.RegionId[this]; set => fields.RegionId[this] = value; }

    [Localizable(true), NameProperty]
    public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

    [Localizable(true), UpdatePermission("Regions:Notes")]
    public string? Notes { get => fields.Notes[this]; set => fields.Notes[this] = value; }

    public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field RegionId = null!;
        public StringField Name = null!;
        public StringField Notes = null!;
        public StringField Code = null!;
    }
}
