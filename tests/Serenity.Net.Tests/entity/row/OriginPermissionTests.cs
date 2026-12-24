namespace Serenity.Data;

public class OriginPermissionTests
{
    [TableName("Sources")]
    public class SourceRow : Row<SourceRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [ReadPermission("Source:Read")]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        [MinSelectLevel(SelectLevel.Never)]
        public string? Hidden { get => fields.Hidden[this]; set => fields.Hidden[this] = value; }

        [MinSelectLevel(SelectLevel.Details)]
        public string? Notes { get => fields.Notes[this]; set => fields.Notes[this] = value; }

        public string? PasswordHash { get => fields.PasswordHash[this]; set => fields.PasswordHash[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
            public StringField Hidden = null!;
            public StringField Notes = null!;
            public StringField PasswordHash = null!;
        }
    }

    [TableName("Middles")]
    public class MiddleRow : Row<MiddleRow.RowFields>, IIdRow
    {
        const string jSource = nameof(jSource);

        [Identity, IdProperty]
        public int? MiddleId { get => fields.MiddleId[this]; set => fields.MiddleId[this] = value; }

        [ForeignKey(typeof(SourceRow)), LeftJoin(jSource)]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [Origin(jSource)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        [Origin(jSource, nameof(SourceRow.Salary)), ReadPermission("Middle:Read")]
        public string? OwnSalary { get => fields.OwnSalary[this]; set => fields.OwnSalary[this] = value; }

        [Origin(jSource)]
        public string? Hidden { get => fields.Hidden[this]; set => fields.Hidden[this] = value; }

        [Origin(jSource, nameof(SourceRow.Hidden)), MinSelectLevel(SelectLevel.List)]
        public string? Shown { get => fields.Shown[this]; set => fields.Shown[this] = value; }

        [Origin(jSource)]
        public string? Notes { get => fields.Notes[this]; set => fields.Notes[this] = value; }

        [Origin(jSource, nameof(SourceRow.PasswordHash))]
        public string? Renamed { get => fields.Renamed[this]; set => fields.Renamed[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field MiddleId = null!;
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
            public StringField OwnSalary = null!;
            public StringField Hidden = null!;
            public StringField Shown = null!;
            public StringField Notes = null!;
            public StringField Renamed = null!;
        }
    }

    [TableName("Lasts")]
    public class LastRow : Row<LastRow.RowFields>
    {
        const string jMiddle = nameof(jMiddle);

        [ForeignKey(typeof(MiddleRow)), LeftJoin(jMiddle)]
        public int? MiddleId { get => fields.MiddleId[this]; set => fields.MiddleId[this] = value; }

        [Origin(jMiddle)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field MiddleId = null!;
            public StringField Salary = null!;
        }
    }

    [TableName("OtherLasts")]
    public class OtherLastRow : Row<OtherLastRow.RowFields>
    {
        const string jMiddle = nameof(jMiddle);

        [ForeignKey(typeof(MiddleRow)), LeftJoin(jMiddle)]
        public int? MiddleId { get => fields.MiddleId[this]; set => fields.MiddleId[this] = value; }

        [Origin(jMiddle, nameof(MiddleRow.OwnSalary))]
        public string? OwnSalary { get => fields.OwnSalary[this]; set => fields.OwnSalary[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field MiddleId = null!;
            public StringField OwnSalary = null!;
        }
    }

    [Fact]
    public void A_Joined_Field_Is_As_Protected_As_Its_Source()
    {
        var fld = MiddleRow.Fields;
        Assert.Equal("Source:Read", fld.Salary.ReadPermission);
        Assert.Equal(SelectLevel.Never, fld.Hidden.MinSelectLevel);
        Assert.Equal(SelectLevel.Never, fld.Renamed.MinSelectLevel);
        Assert.True(fld.Renamed.Flags.HasFlag(FieldFlags.DenyFiltering));
    }

    [Fact]
    public void The_Own_Attributes_Of_A_Joined_Field_Win()
    {
        var fld = MiddleRow.Fields;
        Assert.Equal("Middle:Read", fld.OwnSalary.ReadPermission);
        Assert.Equal(SelectLevel.List, fld.Shown.MinSelectLevel);
        // when the field is selected depends on the row, only Never is taken
        Assert.NotEqual(SelectLevel.Details, fld.Notes.MinSelectLevel);
        Assert.Null(fld.Notes.ReadPermission);
    }

    [Fact]
    public void The_Source_Is_Found_Through_Several_Rows()
    {
        Assert.Equal("Source:Read", LastRow.Fields.Salary.ReadPermission);
        Assert.Equal("Middle:Read", OtherLastRow.Fields.OwnSalary.ReadPermission);
    }

    [TableName("Views"), ReadPermission("View:Read"), ServiceLookupPermission("View:Lookup")]
    public class ViewRow : Row<ViewRow.RowFields>, IIdRow
    {
        const string jSource = nameof(jSource);

        [Identity, IdProperty]
        public int? ViewId { get => fields.ViewId[this]; set => fields.ViewId[this] = value; }

        [ForeignKey(typeof(SourceRow)), LeftJoin(jSource)]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [Origin(jSource)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        [Origin(jSource, nameof(SourceRow.Salary)), ReadPermission("Source:Read")]
        public string? OwnSalary { get => fields.OwnSalary[this]; set => fields.OwnSalary[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field ViewId = null!;
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
            public StringField OwnSalary = null!;
        }
    }

    [Theory]
    [InlineData("View:Read", true)]
    [InlineData("View:Lookup", false)]
    public void The_Permission_Of_The_Source_Does_Not_Open_A_Field_To_Lookups(string permission, bool allowed)
    {
        var context = new NullRequestContext().WithPermissions(x => x == permission || x == "Source:Read");
        List<string> list(BaseCriteria? criteria = null)
        {
            List<string>? columns = null;
            using var connection = new MockDbConnection().InterceptExecuteReader(args =>
            {
                columns = [.. ((ISqlQueryExtensible)args.Query.AssertNotNull()).Columns.Select(x => x.ColumnName)];
                return new MockDbDataReader();
            });
            new ListRequestHandler<ViewRow>(context).List(connection, new()
            {
                IncludeColumns = [nameof(ViewRow.Salary), nameof(ViewRow.OwnSalary)],
                Criteria = criteria
            });
            return columns!;
        }

        Assert.Equal(allowed, list().Contains(nameof(ViewRow.Salary)));
        // a permission of the field itself does
        Assert.Contains(nameof(ViewRow.OwnSalary), list(new Criteria(nameof(ViewRow.OwnSalary)) == "5"));

        var criteria = new Criteria(nameof(ViewRow.Salary)) == "5";
        if (allowed)
            Assert.NotEmpty(list(criteria));
        else
            Assert.Throws<ValidationError>(() => list(criteria));
    }

    [TableName("Views"), FieldReadPermission("View:Fields", ApplyToLookups = false)]
    public class FieldPermissionRow : Row<FieldPermissionRow.RowFields>
    {
        const string jSource = nameof(jSource);

        [ForeignKey(typeof(SourceRow)), LeftJoin(jSource)]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [Origin(jSource)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        [Origin(jSource, nameof(SourceRow.Salary)), LookupInclude]
        public string? LookupSalary { get => fields.LookupSalary[this]; set => fields.LookupSalary[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
            public StringField LookupSalary = null!;
        }
    }

    [TableName("Views"), FieldReadPermission("View Fields", ApplyToLookups = false)]
    public class SpacePermissionRow : Row<SpacePermissionRow.RowFields>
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

    [Fact]
    public void A_Joined_Field_Needs_Both_Permissions_Also_If_One_Has_Spaces()
    {
        var fld = new SpacePermissionRow().GetFields();

        Assert.Equal("View Fields", fld.SourceId.ReadPermission);
        Assert.Equal("\"View Fields\"&Source:Read", fld.Salary.ReadPermission);
        Assert.False(fld.Salary.IsReadPermissionInherited);

        static bool has(params string[] keys) => PermissionExpressionParser.HasPermission(
            SpacePermissionRow.Fields.Salary.ReadPermission!, x => keys.Contains(x));
        Assert.True(has("View Fields", "Source:Read"));
        Assert.False(has("View Fields"));
        Assert.False(has("Source:Read"));
    }

    [TableName("Guarded"), FieldReadPermission("Guarded:Fields", ApplyToLookups = false)]
    public class GuardedRow : Row<GuardedRow.RowFields>
    {
        const string jSource = nameof(jSource);

        [Identity]
        public int? GuardedId { get => fields.GuardedId[this]; set => fields.GuardedId[this] = value; }

        [NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [LookupInclude]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        public string? Phone { get => fields.Phone[this]; set => fields.Phone[this] = value; }

        [ReadPermission("Guarded:Tax")]
        public string? TaxId { get => fields.TaxId[this]; set => fields.TaxId[this] = value; }

        [ForeignKey(typeof(SourceRow)), LeftJoin(jSource)]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [Origin(jSource)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field GuardedId = null!;
            public StringField Name = null!;
            public StringField Code = null!;
            public StringField Phone = null!;
            public StringField TaxId = null!;
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
        }
    }

    [TableName("Users of Guarded")]
    public class GuardedViewRow : Row<GuardedViewRow.RowFields>
    {
        const string jGuarded = nameof(jGuarded);

        [ForeignKey(typeof(GuardedRow)), LeftJoin(jGuarded)]
        public int? GuardedId { get => fields.GuardedId[this]; set => fields.GuardedId[this] = value; }

        [Origin(jGuarded, nameof(GuardedRow.GuardedId))]
        public int? SameId { get => fields.SameId[this]; set => fields.SameId[this] = value; }

        [Origin(jGuarded)]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [Origin(jGuarded)]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        [Origin(jGuarded)]
        public string? Phone { get => fields.Phone[this]; set => fields.Phone[this] = value; }

        [Origin(jGuarded)]
        public string? TaxId { get => fields.TaxId[this]; set => fields.TaxId[this] = value; }

        [Origin(jGuarded)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        [Origin(jGuarded, nameof(GuardedRow.Phone)), ReadPermission("Own:Read")]
        public string? OwnPhone { get => fields.OwnPhone[this]; set => fields.OwnPhone[this] = value; }

        [Origin(jGuarded, nameof(GuardedRow.Phone), IgnoreReadPermission = true)]
        public string? OpenPhone { get => fields.OpenPhone[this]; set => fields.OpenPhone[this] = value; }

        [Origin(jGuarded, nameof(GuardedRow.TaxId), IgnoreReadPermission = true)]
        public string? OpenTaxId { get => fields.OpenTaxId[this]; set => fields.OpenTaxId[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field GuardedId = null!;
            public Int32Field SameId = null!;
            public StringField Name = null!;
            public StringField Code = null!;
            public StringField Phone = null!;
            public StringField TaxId = null!;
            public StringField Salary = null!;
            public StringField OwnPhone = null!;
            public StringField OpenPhone = null!;
            public StringField OpenTaxId = null!;
        }
    }

    [Fact]
    public void A_Joined_Field_Needs_The_Permission_That_Its_Source_Row_Has_For_Its_Fields()
    {
        var fld = GuardedViewRow.Fields;
        Assert.Equal("Guarded:Fields", fld.Phone.ReadPermission);
        Assert.True(fld.Phone.IsReadPermissionInherited);
        Assert.Equal("Guarded:Tax", fld.TaxId.ReadPermission);
        Assert.Equal("Guarded:Fields&Source:Read", fld.Salary.ReadPermission);

        // the source row leaves its lookup fields out
        Assert.Null(fld.SameId.ReadPermission);
        Assert.Null(fld.Name.ReadPermission);
        Assert.Null(fld.Code.ReadPermission);
    }

    [Fact]
    public void A_Joined_Field_Has_The_Permission_That_Its_Source_Has()
    {
        var source = new GuardedRow().GetFields();
        var fld = GuardedViewRow.Fields;
        foreach (var (joined, field) in new (Field, Field)[] { (fld.SameId, source.GuardedId), (fld.Name, source.Name), (fld.Code, source.Code),
            (fld.Phone, source.Phone), (fld.TaxId, source.TaxId), (fld.Salary, source.Salary) })
            Assert.Equal(field.ReadPermission, joined.ReadPermission);
    }

    [Fact]
    public void A_Joined_Field_Can_Have_Another_Permission_Than_Its_Source_Or_None()
    {
        var fld = GuardedViewRow.Fields;
        Assert.Equal("Own:Read", fld.OwnPhone.ReadPermission);
        Assert.Null(fld.OpenPhone.ReadPermission);
        Assert.Null(fld.OpenTaxId.ReadPermission);
    }

    [TableName("AllGuarded"), FieldReadPermission("All:Fields")]
    public class AllGuardedRow : Row<AllGuardedRow.RowFields>
    {
        const string jSource = nameof(jSource);

        [ForeignKey(typeof(SourceRow)), LeftJoin(jSource)]
        public int? SourceId { get => fields.SourceId[this]; set => fields.SourceId[this] = value; }

        [Origin(jSource)]
        public string? Salary { get => fields.Salary[this]; set => fields.Salary[this] = value; }

        [NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field SourceId = null!;
            public StringField Salary = null!;
            public StringField Name = null!;
        }
    }

    [TableName("AllGuardedViews")]
    public class AllGuardedViewRow : Row<AllGuardedViewRow.RowFields>
    {
        const string jAll = nameof(jAll);

        [ForeignKey(typeof(AllGuardedRow), nameof(AllGuardedRow.SourceId)), LeftJoin(jAll)]
        public int? AllId { get => fields.AllId[this]; set => fields.AllId[this] = value; }

        [Origin(jAll)]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field AllId = null!;
            public StringField Name = null!;
        }
    }

    [Fact]
    public void A_Permission_For_All_The_Fields_Of_A_Row_Is_Also_For_Its_Name_And_Doesnt_Replace_The_One_Of_A_Source()
    {
        Assert.Equal("All:Fields&Source:Read", AllGuardedRow.Fields.Salary.ReadPermission);
        Assert.Equal("All:Fields", AllGuardedRow.Fields.Name.ReadPermission);
        Assert.Equal("All:Fields", AllGuardedViewRow.Fields.Name.ReadPermission);
    }

    [Fact]
    public void A_Joined_Field_Needs_The_Permission_Of_The_Row_For_Its_Fields_And_The_One_Of_Its_Source()
    {
        // it is given to the fields when the first row is created, unless it is for the lookup fields too
        var fld = new FieldPermissionRow().GetFields();

        Assert.Equal("View:Fields&Source:Read", fld.Salary.ReadPermission);
        Assert.Equal("View:Fields", fld.SourceId.ReadPermission);
        Assert.False(fld.Salary.IsReadPermissionInherited);
        // the row leaves its lookup fields out, so they are as protected as their source
        Assert.Equal("Source:Read", fld.LookupSalary.ReadPermission);
        Assert.True(fld.LookupSalary.IsReadPermissionInherited);
    }

    [FieldInsertPermission("Row:Insert"), FieldUpdatePermission("Row:Update")]
    public class ModifyRow : Row<ModifyRow.RowFields>
    {
        [ModifyPermission("Own:Modify")]
        public string? Own { get => fields.Own[this]; set => fields.Own[this] = value; }

        public string? Other { get => fields.Other[this]; set => fields.Other[this] = value; }

        [Updatable(false), Identity]
        public int? Created { get => fields.Created[this]; set => fields.Created[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField Own = null!;
            public StringField Other = null!;
            public readonly Int32Field Created;

            public RowFields()
            {
                Created = new Int32Field(this, "Created", null, 0, FieldFlags.NotNull);
            }
        }
    }

    [Fact]
    public void The_Modify_Permission_Of_A_Property_Comes_Before_The_Ones_Of_The_Row()
    {
        var fld = ModifyRow.Fields;
        Assert.Equal("Own:Modify", fld.Own.InsertPermission);
        Assert.Equal("Own:Modify", fld.Own.UpdatePermission);
        Assert.Equal("Row:Insert", fld.Other.InsertPermission);
        Assert.Equal("Row:Update", fld.Other.UpdatePermission);
    }

    [Fact]
    public void A_Flag_That_A_Field_Doesnt_Have_Is_Not_Added_When_It_Is_Removed()
    {
        var flags = ModifyRow.Fields.Created.Flags;
        Assert.False(flags.HasFlag(FieldFlags.Updatable));
        Assert.False(flags.HasFlag(FieldFlags.Insertable));
        Assert.True(flags.HasFlag(FieldFlags.NotNull));
    }
}
