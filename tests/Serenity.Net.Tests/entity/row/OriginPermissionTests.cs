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
