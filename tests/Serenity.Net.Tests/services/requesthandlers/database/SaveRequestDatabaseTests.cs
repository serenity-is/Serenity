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

    [ConnectionKey("Default"), TableName("Device"), ReadPermission(SpecialPermissionKeys.Public)]
    private class DeviceRow : Row<DeviceRow.RowFields>, IIdRow, IPasswordRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public string? Token { get => fields.Token[this]; set => fields.Token[this] = value; }

        [MinSelectLevel(SelectLevel.Never), UpdatePermission("Pin")]
        public string? Pin { get => fields.Pin[this]; set => fields.Pin[this] = value; }

        [MinSelectLevel(SelectLevel.Never), Updatable(false), ReadPermission("Denied")]
        public string? Denied { get => fields.Denied[this]; set => fields.Denied[this] = value; }

        public string? Digest { get => fields.Digest[this]; set => fields.Digest[this] = value; }

        [MinSelectLevel(SelectLevel.List), Updatable(false)]
        public string? Seed { get => fields.Seed[this]; set => fields.Seed[this] = value; }

        StringField IPasswordRow.PasswordHashField => fields.Digest;

        StringField IPasswordRow.PasswordSaltField => fields.Seed;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public StringField Token = null!;
            public StringField Pin = null!;
            public StringField Denied = null!;
            public StringField Digest = null!;
            public StringField Seed = null!;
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
    public async Task A_Field_That_Is_Never_Selected_Is_Ignored_For_Every_Value(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(DeviceRow));
        services.Execute("INSERT INTO Device (Name, Token, Pin, Denied, Digest, Seed) VALUES ('a', 't', 'p', 'd', 'h', 's')");

        foreach (var row in new DeviceRow[] { new() { Token = "t" }, new() { Token = "x" }, new() { Pin = "p" }, new() { Pin = "x" },
            new() { Digest = "h" }, new() { Digest = "x" } })
            await services.Update(1, row);
        Assert.Equal("a:t:p:h", services.Query("SELECT Name, Token, Pin, Digest FROM Device"));

        // the log tells it, without the value
        var warnings = services.Commands.Where(x => x.Contains("is ignored")).ToList();
        Assert.Equal(3, warnings.Count);
        Assert.Contains("The value for Token of ", warnings[0]);

        services.Permissions.Add("Pin");
        await services.Update(1, new DeviceRow { Pin = "new" });
        Assert.Equal("new", services.Query("SELECT Pin FROM Device"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Other_Read_Only_Fields_Are_Not_Ignored(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(DeviceRow));
        services.Execute("INSERT INTO Device (Name, Denied, Seed) VALUES ('a', 'd', 's')");

        foreach (var row in new DeviceRow[] { new() { Denied = "d" }, new() { Denied = "x" }, new() { Seed = "x" } })
            Assert.Equal("ReadOnly", (await Assert.ThrowsAsync<ValidationError>(() => services.Update(1, row))).ErrorCode);
        await services.Update(1, new DeviceRow { Name = "b", Seed = "s" });
        Assert.Equal("b:d:s", services.Query("SELECT Name, Denied, Seed FROM Device"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Row_That_Is_Loaded_With_All_Its_Fields_Can_Be_Saved(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(DeviceRow));
        services.Permissions.Add("Denied");
        services.Execute("INSERT INTO Device (Name, Token, Pin, Denied, Digest, Seed) VALUES ('a', 't', 'p', 'd', 'h', 's')");

        var row = services.Connection.ById<DeviceRow>(1);
        Assert.Equal("t", row.Token);
        row.Name = "b";
        await services.Update(1, row);
        Assert.Equal("b:t:p:d:h:s", services.Query("SELECT Name, Token, Pin, Denied, Digest, Seed FROM Device"));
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
