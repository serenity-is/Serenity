namespace Serenity.Web;

public class DistinctValuesScriptTests
{
    [ReadPermission("Row")]
    private class FieldPermissionRow : Row<FieldPermissionRow.RowFields>
    {
        [ReadPermission("Field")]
        public string? City { get => fields.City[this]; set => fields.City[this] = value; }

        public string? Plain { get => fields.Plain[this]; set => fields.Plain[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField City = null!;
            public StringField Plain = null!;
        }
    }

    [ReadPermission("Row"), FieldReadPermission("Field")]
    private class ClassFieldPermissionRow : Row<ClassFieldPermissionRow.RowFields>
    {
        public string? City { get => fields.City[this]; set => fields.City[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField City = null!;
        }
    }

    private class NoRowPermissionRow : Row<NoRowPermissionRow.RowFields>
    {
        [ReadPermission("Field")]
        public string? City { get => fields.City[this]; set => fields.City[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField City = null!;
        }
    }

    [TableName("Sources")]
    private class SourceRow : Row<SourceRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [ReadPermission("Source")]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
        }
    }

    [TableName("Joined"), ReadPermission("Row")]
    private class JoinedFieldRow : Row<JoinedFieldRow.RowFields>
    {
        const string jSource = nameof(jSource);

        [ForeignKey(typeof(SourceRow)), LeftJoin(jSource)]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [Origin(jSource)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
        }
    }

    private static bool HasPermission(DynamicScript script, params string[] granted) =>
        script.HasPermission(new MockPermissions(granted.Contains));

    private static MockSqlConnections Connections()
    {
        return new MockSqlConnections
        {
            OnNewByKey = _ => new MockDbConnection()
                .InterceptExecuteReader(_ => new MockDbDataReader())
        };
    }

    [Fact]
    public void Constructor_Throws_For_Null_Arguments()
    {
        Assert.Throws<ArgumentNullException>(() => new DistinctValuesScript<IdNameRow>(null!, "Name"));
        Assert.Throws<ArgumentNullException>(() => new DistinctValuesScript<IdNameRow>(Connections(), null!));
    }

    [Fact]
    public void Constructor_Throws_When_Property_Not_Found()
    {
        Assert.Throws<InvalidProgramException>(() =>
            new DistinctValuesScript<IdNameRow>(Connections(), "NotAField"));
    }

    [Fact]
    public void Constructor_Sets_Fields()
    {
        var script = new DistinctValuesScript<IdNameRow>(Connections(), "Name");

        Assert.Equal("v", script.IdField);
        Assert.Equal("v", script.TextField);
    }

    [Fact]
    public void GetScript_Produces_Distinct_Lookup()
    {
        var script = new DistinctValuesScript<IdNameRow>(Connections(), "Name")
        {
            LookupKey = "Distinct.Test"
        };

        var result = script.GetScript();

        Assert.Contains("Lookup.Distinct.Test", result);
        Assert.Contains(".map", result);
    }

    [Fact]
    public void GetScriptData_Returns_Data()
    {
        var script = new DistinctValuesScript<IdNameRow>(Connections(), "Name");
        Assert.NotNull(script.GetScriptData());
    }

    [Fact]
    public void HasPermission_Needs_The_Permission_Of_The_Row_For_A_Plain_Field()
    {
        var script = new DistinctValuesScript<FieldPermissionRow>(Connections(), "Plain");

        Assert.Equal("Row", script.Permission);
        Assert.True(HasPermission(script, "Row"));
        Assert.False(HasPermission(script, "Field"));
    }

    [Fact]
    public void HasPermission_Needs_The_Permissions_Of_Both_The_Field_And_The_Row()
    {
        var script = new DistinctValuesScript<FieldPermissionRow>(Connections(), "City");

        Assert.False(HasPermission(script, "Field"));
        Assert.False(HasPermission(script, "Row"));
        Assert.True(HasPermission(script, "Row", "Field"));
    }

    [Fact]
    public void HasPermission_Needs_The_FieldReadPermission_Of_The_Row()
    {
        var script = new DistinctValuesScript<ClassFieldPermissionRow>(Connections(), "City");

        Assert.False(HasPermission(script, "Row"));
        Assert.False(HasPermission(script, "Field"));
        Assert.True(HasPermission(script, "Row", "Field"));
    }

    [Fact]
    public void HasPermission_Needs_The_Permissions_Of_Both_The_Source_Of_A_Joined_Field_And_The_Row()
    {
        var script = new DistinctValuesScript<JoinedFieldRow>(Connections(), "Salary");

        Assert.False(HasPermission(script, "Source"));
        Assert.False(HasPermission(script, "Row"));
        Assert.True(HasPermission(script, "Row", "Source"));
    }

    [Fact]
    public void HasPermission_Only_Needs_An_Assigned_Permission()
    {
        var script = new DistinctValuesScript<FieldPermissionRow>(Connections(), "City") { Permission = "Explicit" };

        Assert.True(HasPermission(script, "Explicit"));
        Assert.False(HasPermission(script, "Row", "Field"));
    }

    [Fact]
    public void HasPermission_Only_Needs_The_Permission_Of_The_Field_If_The_Row_Has_None()
    {
        var script = new DistinctValuesScript<NoRowPermissionRow>(Connections(), "City");

        Assert.True(HasPermission(script, "Field"));
        Assert.False(HasPermission(script));
    }
}
