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
