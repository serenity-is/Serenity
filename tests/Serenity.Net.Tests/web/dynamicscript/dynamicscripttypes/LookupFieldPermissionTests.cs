namespace Serenity.Web;

public class LookupFieldPermissionTests
{
    [ConnectionKey("Default"), TableName("Items"), ReadPermission("Items:Read")]
    private class ItemRow : Row<ItemRow.RowFields>, IIdRow, INameRow, IIsDeletedRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [LookupInclude]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        [LookupInclude, ReadPermission("Items:Read")]
        public string? SameCode { get => fields.SameCode[this]; set => fields.SameCode[this] = value; }

        [LookupInclude, ReadPermission("Items:Cost")]
        public string? Cost { get => fields.Cost[this]; set => fields.Cost[this] = value; }

        [LookupInclude, MinSelectLevel(SelectLevel.Never)]
        public string? Hidden { get => fields.Hidden[this]; set => fields.Hidden[this] = value; }

        [NotNull]
        public bool? IsDeleted { get => fields.IsDeleted[this]; set => fields.IsDeleted[this] = value; }

        BooleanField IIsDeletedRow.IsDeletedField => fields.IsDeleted;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public StringField Code = null!;
            public StringField SameCode = null!;
            public StringField Cost = null!;
            public StringField Hidden = null!;
            public BooleanField IsDeleted = null!;
        }
    }

    private static (MockSqlConnections connections, List<string> queries) Connections()
    {
        var queries = new List<string>();
        return (new MockSqlConnections
        {
            OnNewByKey = _ => new MockDbConnection().InterceptExecuteReader(args =>
            {
                queries.Add(args.CommandText);
                return new MockDbDataReader();
            })
        }, queries);
    }

    [Fact]
    public void A_Row_Lookup_Leaves_Out_The_Fields_With_Another_Permission()
    {
        var (connections, queries) = Connections();
        new RowLookupScript<ItemRow>(connections) { LookupKey = "Test" }.GetScript();

        var sql = Assert.Single(queries);
        Assert.Contains("Name", sql);
        Assert.Contains("T0.Code", sql.Replace("[", "").Replace("]", ""));
        Assert.Contains("SameCode", sql);
        Assert.DoesNotContain("Cost", sql);
        Assert.DoesNotContain("Hidden", sql);
    }

    [Fact]
    public void A_Lookup_With_The_Permission_Of_The_Field_Has_It()
    {
        var (connections, queries) = Connections();
        new RowLookupScript<ItemRow>(connections) { LookupKey = "Test", Permission = "Items:Cost" }.GetScript();
        Assert.Contains("Cost", Assert.Single(queries));
    }

    [Theory, InlineData(false), InlineData(true)]
    public void Deleted_Records_Are_Only_In_The_Lookup_When_Wanted(bool includeDeleted)
    {
        var (connections, queries) = Connections();
        new RowLookupScript<ItemRow>(connections) { LookupKey = "Test", IncludeDeleted = includeDeleted }.GetScript();
        new DistinctValuesScript<ItemRow>(connections, "Code") { LookupKey = "Test", IncludeDeleted = includeDeleted }.GetScript();

        Assert.Equal(2, queries.Count);
        Assert.All(queries, x => Assert.Equal(!includeDeleted, x.Contains("IsDeleted")));
    }

    [Fact]
    public void Distinct_Values_Need_The_Permission_Of_The_Field()
    {
        var (connections, _) = Connections();
        Assert.Equal("Items:Read", new DistinctValuesScript<ItemRow>(connections, "Code").Permission);
        Assert.Equal("Items:Cost", new DistinctValuesScript<ItemRow>(connections, "Cost").Permission);
        Assert.Equal(SpecialPermissionKeys.Deny, new DistinctValuesScript<ItemRow>(connections, "Hidden").Permission);
    }
}
