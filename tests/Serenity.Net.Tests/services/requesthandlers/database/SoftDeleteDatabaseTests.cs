namespace Serenity.Services;

public class SoftDeleteDatabaseTests
{
    [ConnectionKey("Default"), TableName("Code"), ReadPermission(SpecialPermissionKeys.Public), DeletePermission("Delete")]
    private class CodeRow : Row<CodeRow.RowFields>, IIdRow, IIsActiveDeletedRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(20), Unique(IgnoreDeleted = true), NameProperty, NotNull]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        [NotNull, DefaultValue(1)]
        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

        Int16Field IIsActiveRow.IsActiveField => fields.IsActive;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Code = null!;
            public Int16Field IsActive = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Pair"), ReadPermission(SpecialPermissionKeys.Public), UniqueConstraint(["First", "Second"], IgnoreDeleted = true)]
    private class PairRow : Row<PairRow.RowFields>, IIdRow, IIsActiveDeletedRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public int? First { get => fields.First[this]; set => fields.First[this] = value; }

        public int? Second { get => fields.Second[this]; set => fields.Second[this] = value; }

        [NotNull, DefaultValue(1)]
        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

        Int16Field IIsActiveRow.IsActiveField => fields.IsActive;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public Int32Field First = null!;
            public Int32Field Second = null!;
            public Int16Field IsActive = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Flag"), ReadPermission(SpecialPermissionKeys.Public)]
    private class FlagRow : Row<FlagRow.RowFields>, IIdRow, IIsDeletedRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotNull, DefaultValue(false)]
        public bool? IsDeleted { get => fields.IsDeleted[this]; set => fields.IsDeleted[this] = value; }

        BooleanField IIsDeletedRow.IsDeletedField => fields.IsDeleted;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public BooleanField IsDeleted = null!;
        }
    }

    [ConnectionKey("Default"), TableName("GuidLog"), ReadPermission(SpecialPermissionKeys.Public)]
    private class GuidLogRow : Row<GuidLogRow.RowFields>, IIdRow, IIsActiveDeletedRow, IDeleteLogRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotNull, DefaultValue(1)]
        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

        public DateTime? DeleteDate { get => fields.DeleteDate[this]; set => fields.DeleteDate[this] = value; }

        public Guid? DeleteUserId { get => fields.DeleteUserId[this]; set => fields.DeleteUserId[this] = value; }

        Int16Field IIsActiveRow.IsActiveField => fields.IsActive;

        DateTimeField IDeleteLogRow.DeleteDateField => fields.DeleteDate;

        Field IDeleteLogRow.DeleteUserIdField => fields.DeleteUserId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int16Field IsActive = null!;
            public DateTimeField DeleteDate = null!;
            public GuidField DeleteUserId = null!;
        }
    }

    [ConnectionKey("Default"), TableName("DateLog"), ReadPermission(SpecialPermissionKeys.Public), DeletePermission("Delete")]
    private class DateLogRow : Row<DateLogRow.RowFields>, IIdRow, IDeleteLogRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public DateTime? DeleteDate { get => fields.DeleteDate[this]; set => fields.DeleteDate[this] = value; }

        public int? DeleteUserId { get => fields.DeleteUserId[this]; set => fields.DeleteUserId[this] = value; }

        DateTimeField IDeleteLogRow.DeleteDateField => fields.DeleteDate;

        Field IDeleteLogRow.DeleteUserIdField => fields.DeleteUserId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public DateTimeField DeleteDate = null!;
            public Int32Field DeleteUserId = null!;
        }
    }

    [ConnectionKey("Default"), TableName("ImportLog"), ReadPermission(SpecialPermissionKeys.Public)]
    private class ImportLogRow : Row<ImportLogRow.RowFields>, IIdRow, IDeleteLogRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Insertable(true)]
        public DateTime? DeleteDate { get => fields.DeleteDate[this]; set => fields.DeleteDate[this] = value; }

        [Insertable(true)]
        public int? DeleteUserId { get => fields.DeleteUserId[this]; set => fields.DeleteUserId[this] = value; }

        DateTimeField IDeleteLogRow.DeleteDateField => fields.DeleteDate;

        Field IDeleteLogRow.DeleteUserIdField => fields.DeleteUserId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public DateTimeField DeleteDate = null!;
            public Int32Field DeleteUserId = null!;
        }
    }

    [ConnectionKey("Default"), TableName("FlagLog"), ReadPermission(SpecialPermissionKeys.Public), DeletePermission("Delete")]
    private class FlagLogRow : Row<FlagLogRow.RowFields>, IIdRow, IIsDeletedRow, IDeleteLogRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotNull, DefaultValue(false)]
        public bool? IsDeleted { get => fields.IsDeleted[this]; set => fields.IsDeleted[this] = value; }

        public DateTime? DeleteDate { get => fields.DeleteDate[this]; set => fields.DeleteDate[this] = value; }

        public int? DeleteUserId { get => fields.DeleteUserId[this]; set => fields.DeleteUserId[this] = value; }

        BooleanField IIsDeletedRow.IsDeletedField => fields.IsDeleted;

        DateTimeField IDeleteLogRow.DeleteDateField => fields.DeleteDate;

        Field IDeleteLogRow.DeleteUserIdField => fields.DeleteUserId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public BooleanField IsDeleted = null!;
            public DateTimeField DeleteDate = null!;
            public Int32Field DeleteUserId = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Ext"), ReadPermission(SpecialPermissionKeys.Public)]
    private class ExtRow : Row<ExtRow.RowFields>, IIdRow
    {
        [PrimaryKey, IdProperty, NotNull]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50)]
        public string? Note { get => fields.Note[this]; set => fields.Note[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Note = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Main"), ReadPermission(SpecialPermissionKeys.Public), UpdatableExtension("ext", typeof(ExtRow), CascadeDelete = true)]
    private class MainRow : Row<MainRow.RowFields>, IIdRow, IIsActiveDeletedRow
    {
        [Identity, IdProperty, ForeignKey(typeof(ExtRow)), LeftJoin("ext")]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotNull, DefaultValue(1)]
        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

        [Expression("ext.Note"), Updatable(true), Insertable(true)]
        public string? Note { get => fields.Note[this]; set => fields.Note[this] = value; }

        Int16Field IIsActiveRow.IsActiveField => fields.IsActive;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int16Field IsActive = null!;
            public StringField Note = null!;
        }
    }

    [ConnectionKey("Default"), TableName("ForcedMain"), ReadPermission(SpecialPermissionKeys.Public), UpdatableExtension("ext", typeof(ExtRow), CascadeDelete = true, ForceCascadeDelete = true)]
    private class ForcedMainRow : Row<ForcedMainRow.RowFields>, IIdRow, IIsActiveDeletedRow
    {
        [Identity, IdProperty, ForeignKey(typeof(ExtRow)), LeftJoin("ext")]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotNull, DefaultValue(1)]
        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

        [Expression("ext.Note"), Updatable(true), Insertable(true)]
        public string? Note { get => fields.Note[this]; set => fields.Note[this] = value; }

        Int16Field IIsActiveRow.IsActiveField => fields.IsActive;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int16Field IsActive = null!;
            public StringField Note = null!;
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task An_Update_Cant_Set_The_Deleted_State(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(CodeRow), typeof(FlagRow));
        services.Permissions.Add("Delete");
        var code = await services.Create(new CodeRow { Code = "a" });
        var flag = await services.Create(new FlagRow { Name = "a" });

        Assert.Equal("InvalidValue", (await Assert.ThrowsAsync<ValidationError>(() =>
            services.Update(code, new CodeRow { IsActive = -1 }))).ErrorCode);
        Assert.Equal("InvalidValue", (await Assert.ThrowsAsync<ValidationError>(() =>
            services.Update(flag, new FlagRow { IsDeleted = true }))).ErrorCode);

        await services.Update(code, new CodeRow { IsActive = 0 });
        await services.Update(flag, new FlagRow { Name = "b", IsDeleted = false });
        Assert.Equal("0", services.Query("SELECT IsActive FROM Code"));
        Assert.Equal("b:0", services.Query("SELECT Name, IsDeleted FROM Flag"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Save_Cant_Set_The_Delete_Log_Fields(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(DateLogRow), typeof(GuidLogRow));
        var dateLog = await services.Create(new DateLogRow { Name = "a", DeleteDate = null, DeleteUserId = null });
        var guidLog = await services.Create(new GuidLogRow { Name = "a" });

        async Task isReadOnly(Func<Task> action) =>
            Assert.Equal("ReadOnly", (await Assert.ThrowsAsync<ValidationError>(action)).ErrorCode);

        await isReadOnly(() => services.Update(dateLog, new DateLogRow { DeleteDate = new DateTime(2020, 1, 1) }));
        await isReadOnly(() => services.Update(dateLog, new DateLogRow { DeleteUserId = 1 }));
        await isReadOnly(() => services.Create(new DateLogRow { Name = "b", DeleteDate = new DateTime(2020, 1, 1) }));
        await isReadOnly(() => services.Update(guidLog, new GuidLogRow { DeleteDate = new DateTime(2020, 1, 1) }));
        Assert.Equal("1:a:null:null", services.Query("SELECT Id, Name, DeleteDate, DeleteUserId FROM DateLog"));
        Assert.Equal("1:a:null", services.Query("SELECT Id, Name, DeleteDate FROM GuidLog"));

        // a dialog sends all the fields back
        await services.Update(dateLog, new DateLogRow { Name = "c", DeleteDate = null, DeleteUserId = null });
        Assert.Equal("c", services.Query("SELECT Name FROM DateLog"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task The_Delete_Log_Fields_Can_Be_Set_If_They_Are_Marked_As_Insertable(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ImportLogRow));
        await services.Create(new ImportLogRow { DeleteDate = new DateTime(2020, 1, 1), DeleteUserId = 7 });

        Assert.Equal("1:7", services.Query("SELECT DeleteDate IS NOT NULL, DeleteUserId FROM ImportLog"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Record_With_A_Delete_Date_Cant_Be_Updated(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(DateLogRow));
        services.Permissions.Add("Delete");
        var id = await services.Create(new DateLogRow { Name = "a" });
        await services.Delete<DateLogRow>(id);

        Assert.Equal("RecordNotActive", (await Assert.ThrowsAsync<ValidationError>(() =>
            services.Update(id, new DateLogRow { Name = "b" }))).ErrorCode);
        Assert.Equal("a:1", services.Query("SELECT Name, DeleteUserId FROM DateLog"));

        await services.Undelete<DateLogRow>(id);
        await services.Update(id, new DateLogRow { Name = "b" });
        Assert.Equal("b:null", services.Query("SELECT Name, DeleteDate FROM DateLog"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Record_Is_Not_Deleted_By_Its_Delete_Date_If_It_Has_A_Deleted_State(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(GuidLogRow), typeof(FlagLogRow));
        var guidLog = await services.Create(new GuidLogRow { Name = "a" });
        var flagLog = await services.Create(new FlagLogRow { Name = "a" });
        services.Execute("UPDATE GuidLog SET DeleteDate = '2020-01-01'; UPDATE FlagLog SET DeleteDate = '2020-01-01'");

        await services.Update(guidLog, new GuidLogRow { Name = "b" });
        await services.Update(flagLog, new FlagLogRow { Name = "b" });
        Assert.Equal("b b", services.Query("SELECT Name FROM GuidLog UNION ALL SELECT Name FROM FlagLog"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Boolean_Deleted_State_Works(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(FlagRow));
        var id = await services.Create(new FlagRow { Name = "a" });

        await services.Delete<FlagRow>(id);
        Assert.Empty((await services.List<FlagRow>()).Entities);

        await services.Undelete<FlagRow>(id);
        Assert.Single((await services.List<FlagRow>()).Entities);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task An_Undelete_Cant_Repeat_A_Unique_Value(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(CodeRow));
        services.Permissions.Add("Delete");
        await services.Create(new CodeRow { Code = "a" });
        await services.Delete<CodeRow>(1);
        await services.Create(new CodeRow { Code = "a" });

        Assert.Equal("UniqueViolation", (await Assert.ThrowsAsync<ValidationError>(() => services.Undelete<CodeRow>(1))).ErrorCode);

        await services.Update(2, new CodeRow { Code = "b" });
        await services.Undelete<CodeRow>(1);
        Assert.Equal("a:1 b:1", services.Query("SELECT Code, IsActive FROM Code"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task An_Undelete_Cant_Repeat_A_Unique_Constraint(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(PairRow));
        await services.Create(new PairRow { First = 1, Second = 2 });
        await services.Delete<PairRow>(1);
        await services.Create(new PairRow { First = 1, Second = 2 });

        Assert.Equal("UniqueViolation", (await Assert.ThrowsAsync<ValidationError>(() => services.Undelete<PairRow>(1))).ErrorCode);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Delete_Records_A_User_With_A_Guid(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(GuidLogRow));
        services.UserId = "5b0f3a52-0c2a-4a3e-9d0e-0a5c1f3c1111";
        await services.Create(new GuidLogRow { Name = "a" });
        await services.Create(new GuidLogRow { Name = "b" });

        await services.Delete<GuidLogRow>(1);
        services.UserId = "not a guid";
        await services.Delete<GuidLogRow>(2);

        Assert.Equal("5b0f3a52-0c2a-4a3e-9d0e-0a5c1f3c1111 null", services.Query("SELECT LOWER(DeleteUserId) FROM GuidLog"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Soft_Delete_Keeps_The_Extension_Record(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(MainRow), typeof(ForcedMainRow), typeof(ExtRow));
        var id = await services.Create(new MainRow { Name = "a", Note = "note" });
        await services.Delete<MainRow>(id);
        Assert.Equal("note", services.Query("SELECT Note FROM Ext"));

        await services.Undelete<MainRow>(id);
        Assert.Equal("note", (await services.Retrieve<MainRow>(id)).Entity.Note);

        services.Execute("DELETE FROM Ext");
        id = await services.Create(new ForcedMainRow { Name = "a", Note = "note" });
        await services.Delete<ForcedMainRow>(id);
        Assert.Equal("", services.Query("SELECT Note FROM Ext"));
    }
}
