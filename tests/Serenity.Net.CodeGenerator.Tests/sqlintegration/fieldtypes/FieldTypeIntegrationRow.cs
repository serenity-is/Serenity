namespace Serenity.Data;

/// <summary>
/// The row of the table that <see cref="FieldTypeIntegrationTests"/> creates. The names are in lower case,
/// so they don't need quotes in any of the databases.
/// </summary>
[TableName("sit_field_types")]
public class FieldTypeIntegrationRow : Row<FieldTypeIntegrationRow.RowFields>, IIdRow
{
    [PrimaryKey, IdProperty]
    public int? id { get => fields.id[this]; set => fields.id[this] = value; }

    public TimeSpan? tm { get => fields.tm[this]; set => fields.tm[this] = value; }

    public DateOnly? dt { get => fields.dt[this]; set => fields.dt[this] = value; }

    public Guid? gd { get => fields.gd[this]; set => fields.gd[this] = value; }

    public bool? yes { get => fields.yes[this]; set => fields.yes[this] = value; }

    [Column("guid_text"), Size(36)]
    public Guid? GuidText { get => fields.GuidText[this]; set => fields.GuidText[this] = value; }

    [Expression("(T0.id / 3.00000)")]
    public decimal? third { get => fields.third[this]; set => fields.third[this] = value; }

    [Expression("(T0.id / 3.00000)")]
    public double? thirdDouble { get => fields.thirdDouble[this]; set => fields.thirdDouble[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field id = null!;
        public TimeSpanField tm = null!;
        public DateOnlyField dt = null!;
        public GuidField gd = null!;
        public BooleanField yes = null!;
        public GuidField GuidText = null!;
        public DecimalField third = null!;
        public DoubleField thirdDouble = null!;
    }
}
