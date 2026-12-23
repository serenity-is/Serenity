namespace Serenity.Data;

public class RowFieldsBaseTestsAttributes
{
    [FieldReadPermission("Secret:Read", ApplyToLookups = false)]
    private sealed class LookupRow : Row<LookupRow.RowFields>, IIdRow, INameRow
    {
        [Identity, IdProperty]
        public int? ID { get => fields.ID[this]; set => fields.ID[this] = value; }

        [NameProperty]
        public string Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [LookupInclude]
        public string Included { get => fields.Included[this]; set => fields.Included[this] = value; }

        [HideOnInsert, HideOnUpdate]
        public string Other { get => fields.Other[this]; set => fields.Other[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field ID = null!;
            public StringField Name = null!;
            public StringField Included = null!;
            public StringField Other = null!;
        }
    }

    [Fact]
    public void Read_Permission_Is_Set_Before_The_First_Row_Is_Created()
    {
        var fields = new LookupRow.RowFields();
        fields.Initialize(null, SqlServer2012Dialect.Instance, null);

        Assert.Equal("Secret:Read", fields.Other.ReadPermission);
        Assert.Equal("Secret:Read", fields.Other.InsertPermission);
        Assert.Equal("Secret:Read", fields.Other.UpdatePermission);
        Assert.Null(fields.ID.ReadPermission);
        Assert.Null(fields.Name.ReadPermission);
        Assert.Null(fields.Included.ReadPermission);
    }

    [Fact]
    public void GetFieldsByAttribute_Returns_A_Field_Once()
    {
        var fields = new LookupRow.RowFields();
        fields.Initialize(null, SqlServer2012Dialect.Instance, null);

        Assert.Same(fields.Other, Assert.Single(fields.GetFieldsByAttribute<Attribute>(), x => x.Name == "Other"));
    }
}
