namespace Serenity.Services;

public class SaveRequestDatabaseTests
{
    [ConnectionKey("Default"), TableName("Employee"), ReadPermission(SpecialPermissionKeys.Public)]
    private class EmployeeRow : Row<EmployeeRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [ReadPermission("Level")]
        public int? Level { get => fields.Level[this]; set => fields.Level[this] = value; }

        [Updatable(false)]
        public int? Fixed { get => fields.Fixed[this]; set => fields.Fixed[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int32Field Level = null!;
            public Int32Field Fixed = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Detail"), ReadPermission(SpecialPermissionKeys.Public)]
    private class DetailRow : Row<DetailRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public int? MasterId { get => fields.MasterId[this]; set => fields.MasterId[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int32Field MasterId = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Master"), ReadPermission(SpecialPermissionKeys.Public)]
    private class MasterRow : Row<MasterRow.RowFields>, IIdRow, IConcurrencyVersionRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [Insertable(false), Updatable(false)]
        public int? Version { get => fields.Version[this]; set => fields.Version[this] = value; }

        [NotMapped, MasterDetailRelation("MasterId")]
        public List<DetailRow>? Details { get => fields.Details[this]; set => fields.Details[this] = value; }

        Field IConcurrencyVersionRow.ConcurrencyVersionField => fields.Version;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int32Field Version = null!;
            public RowListField<DetailRow> Details = null!;
        }
    }

    private class OwnExceptionBehavior : BaseSaveDeleteBehavior, IImplicitBehavior, ISaveExceptionBehavior
    {
        public bool ActivateFor(IRow row) => row is EmployeeRow;

        public override void OnException(ISaveRequestHandler handler, Exception exception)
        {
            if (handler.IsCreate)
                throw new ValidationError("Own", "Own error");
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Field_Without_Read_Permission_Is_Read_Only_For_Every_Value(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(EmployeeRow));
        services.Execute("INSERT INTO Employee (Name, Level, Fixed) VALUES ('a', 5, 6)");

        foreach (var level in new[] { 4, 5 })
            Assert.Equal("ReadOnly", (await Assert.ThrowsAsync<ValidationError>(() =>
                services.Update(1, new EmployeeRow { Level = level }))).ErrorCode);

        await services.Update(1, new EmployeeRow { Name = "b", Fixed = 6 });
        Assert.Equal("b:5:6", services.Query("SELECT Name, Level, Fixed FROM Employee"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Own_Exception_Behaviors_Are_Called_Before_The_Built_In_One(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(EmployeeRow), typeof(OwnExceptionBehavior));
        services.Execute("CREATE UNIQUE INDEX UX_Employee_Name ON Employee (Name)");
        await services.Create(new EmployeeRow { Name = "a" });
        await services.Create(new EmployeeRow { Name = "b" });

        Assert.Equal("Own", (await Assert.ThrowsAsync<ValidationError>(() =>
            services.Create(new EmployeeRow { Name = "a" }))).ErrorCode);
        Assert.Equal("UniqueViolation", (await Assert.ThrowsAsync<ValidationError>(() =>
            services.Update(2, new EmployeeRow { Name = "a" }))).ErrorCode);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task The_Version_Is_Checked_If_Only_The_Details_Are_Saved(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(MasterRow), typeof(DetailRow));
        var id = await services.Create(new MasterRow { Name = "m", Details = [new() { Name = "d" }] });
        services.Execute("UPDATE Master SET Version = 2");

        Assert.Equal("ConcurrencyConflict", (await Assert.ThrowsAsync<ValidationError>(() =>
            services.Update(id, new MasterRow { Version = 1, Details = [new() { Name = "x" }] }))).ErrorCode);
        Assert.Equal("d", services.Query("SELECT Name FROM Detail"));

        await services.Update(id, new MasterRow { Version = 2, Details = [new() { Name = "x" }] });
        await services.Update(id, new MasterRow { Details = [new() { Name = "y" }] });
        Assert.Equal("y", services.Query("SELECT Name FROM Detail"));
    }
}
