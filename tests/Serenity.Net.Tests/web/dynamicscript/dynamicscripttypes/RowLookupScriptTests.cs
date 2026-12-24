namespace Serenity.Web;

public class RowLookupScriptTests
{
    private class TreeRow : Row<TreeRow.RowFields>, IIdRow, INameRow, IParentIdRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public int? ParentId { get => fields.ParentId[this]; set => fields.ParentId[this] = value; }

        public Field ParentIdField => fields.ParentId;

        [LookupInclude]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int32Field ParentId = null!;
            public StringField Code = null!;
        }
    }

    [ReadPermission("Row"), FieldReadPermission("Secret")]
    private class ProtectedNameRow : Row<ProtectedNameRow.RowFields>, IIdRow, INameRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
        }
    }

    /// <summary>Gets the items of a lookup for a table with one record that has the name of the column in each text column.</summary>
    private static (string Items, string Query) GetItems<TRow>()
        where TRow : class, IRow, new()
    {
        string query = "";
        var script = new RowLookupScript<TRow>(new MockSqlConnections
        {
            OnNewByKey = _ => new MockDbConnection().InterceptExecuteReader(args =>
            {
                query = args.CommandText;
                var columns = new TRow().Fields.Select(x => x.Name).Where(x => query[..query.IndexOf("FROM")].Contains($"[{x}]")).ToArray();
                return new MockDbDataReader(columns, [columns.ToDictionary(x => x, x => (object?)(x == "Id" ? 1 : x))]);
            })
        });
        return (JSON.Stringify(((LookupScript.Data)script.GetScriptData()).Items, writeNulls: false), query);
    }

    private static MockSqlConnections Connections()
    {
        return new MockSqlConnections
        {
            OnNewByKey = _ => new MockDbConnection()
                .InterceptExecuteReader(_ => new MockDbDataReader())
        };
    }

    [Fact]
    public void Constructor_Throws_For_Null_Connections()
    {
        Assert.Throws<ArgumentNullException>(() => new RowLookupScript<IdNameRow>(null!));
    }

    [Fact]
    public void Constructor_Reads_Row_Fields()
    {
        var script = new RowLookupScript<IdNameRow>(Connections());

        Assert.Equal("ID", script.IdField);
        Assert.Equal("Name", script.TextField);
        Assert.Null(script.ParentIdField);
    }

    [Fact]
    public void GetScript_Returns_Empty_Lookup_With_No_Rows()
    {
        var script = new RowLookupScript<IdNameRow>(Connections())
        {
            LookupKey = "Test"
        };

        var result = script.GetScript();

        Assert.Contains("Lookup.Test", result);
        Assert.Contains("new ", result);
    }

    [Fact]
    public void GetScriptData_Returns_Data()
    {
        var script = new RowLookupScript<IdNameRow>(Connections());

        Assert.NotNull(script.GetScriptData());
    }

    [Fact]
    public void Constructor_Sets_ParentIdField_For_Tree_Row()
    {
        var script = new RowLookupScript<TreeRow>(Connections());

        Assert.Equal("ParentId", script.ParentIdField);
        Assert.Equal("Id", script.IdField);
        Assert.Equal("Name", script.TextField);
    }

    [ReadPermission("Lookup")]
    private class PermissionRow : Row<PermissionRow.RowFields>, IIdRow, INameRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [NameProperty, LookupInclude(IgnoreReadPermission = true), ReadPermission("Other")]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [LookupInclude, ReadPermission("Other")]
        public string? Hidden { get => fields.Hidden[this]; set => fields.Hidden[this] = value; }

        [LookupInclude(IgnoreReadPermission = true), ReadPermission("Other")]
        public string? Shown { get => fields.Shown[this]; set => fields.Shown[this] = value; }

        [LookupInclude(IgnoreReadPermission = true), MinSelectLevel(SelectLevel.Never)]
        public string? Never { get => fields.Never[this]; set => fields.Never[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public StringField Hidden = null!;
            public StringField Shown = null!;
            public StringField Never = null!;
        }
    }

    [Fact]
    public void GetScript_Selects_Fields_With_Another_Permission_Only_With_IgnoreReadPermission()
    {
        string? sql = null;
        var connections = new MockSqlConnections
        {
            OnNewByKey = _ => new MockDbConnection().InterceptExecuteReader(command =>
            {
                sql = command.CommandText;
                return new MockDbDataReader();
            })
        };

        new RowLookupScript<PermissionRow>(connections) { LookupKey = "Test" }.GetScript();

        Assert.Contains("T0.[Name]", sql);
        Assert.Contains("T0.[Shown]", sql);
        Assert.DoesNotContain("Hidden", sql);
        Assert.DoesNotContain("Never", sql);
    }

    [Fact]
    public void GetScript_Selects_LookupInclude_Fields()
    {
        var script = new RowLookupScript<TreeRow>(Connections()) { LookupKey = "Tree" };

        Assert.Contains("Lookup.Tree", script.GetScript());
    }

    [Fact]
    public void Leaves_Out_A_Name_Protected_By_FieldReadPermission_But_Not_The_Id()
    {
        var (items, query) = GetItems<ProtectedNameRow>();

        Assert.Equal("""[{"Id":1}]""", items);
        Assert.DoesNotContain("[Name]", query);
        Assert.Contains("ORDER BY T0.[Id]", query);
    }
}
