namespace Serenity.Data;

public class FieldExpressionColumnTests
{
    [TableName("Products")]
    private sealed class ProductRow : Row<ProductRow.RowFields>
    {
        [Expression("T0.[Name]")]
        public string Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [Column("CODE"), Expression("t0.CODE")]
        public string Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        [Expression("T0.[Name]")]
        public string Title { get => fields.Title[this]; set => fields.Title[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField Name = null!;
            public StringField Code = null!;
            public StringField Title = null!;
        }
    }

    [Fact]
    public void Expression_Of_The_Own_Column_Is_A_Table_Field()
    {
        var fld = ProductRow.Fields;
        Assert.True(fld.Name.IsTableField());
        Assert.True(fld.Code.IsTableField());
        Assert.False(fld.Name.Flags.HasFlag(FieldFlags.Calculated));
        Assert.False(fld.Code.Flags.HasFlag(FieldFlags.Calculated));
    }

    [Fact]
    public void Expression_Of_Another_Column_Is_Not_A_Table_Field()
    {
        var field = ProductRow.Fields.Title;
        Assert.False(field.IsTableField());
        Assert.True(field.Flags.HasFlag(FieldFlags.Calculated));
        Assert.False(field.Flags.HasFlag(FieldFlags.Foreign));

        var sql = new SqlQuery().From(ProductRow.Fields).Select(field).ToString();
        Assert.Contains("T0.[Name] AS [Title]", sql);
    }

    [Fact]
    public void Expression_Of_Another_Column_Is_Selected_With_The_Table_Fields()
    {
        var row = new ProductRow();
        Assert.Contains("AS [Title]", new SqlQuery().From(row).SelectTableFields().ToString());
        Assert.DoesNotContain("[Title]", new SqlQuery().From(row).Select(ProductRow.Fields.Name).SelectForeignFields(row).ToString());
        Assert.DoesNotContain("[Title]", new SqlQuery().From(row)
            .SelectTableFields(ProductRow.Fields.Title).ToString());
    }
}
