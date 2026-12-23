namespace Serenity.Services;

public class LogFieldDatabaseTests
{
    [ConnectionKey("Default"), TableName("DeleteLog"), ReadPermission(SpecialPermissionKeys.Public)]
    private class DeleteLogRow : Row<DeleteLogRow.RowFields>, IIdRow, IDeleteLogRow, IInsertLogRow, IUpdateLogRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public DateTime? DeleteDate { get => fields.DeleteDate[this]; set => fields.DeleteDate[this] = value; }
        public int? DeleteUserId { get => fields.DeleteUserId[this]; set => fields.DeleteUserId[this] = value; }
        public DateTime? InsertDate { get => fields.InsertDate[this]; set => fields.InsertDate[this] = value; }
        public int? InsertUserId { get => fields.InsertUserId[this]; set => fields.InsertUserId[this] = value; }
        public DateTime? UpdateDate { get => fields.UpdateDate[this]; set => fields.UpdateDate[this] = value; }
        public int? UpdateUserId { get => fields.UpdateUserId[this]; set => fields.UpdateUserId[this] = value; }

        DateTimeField IDeleteLogRow.DeleteDateField => fields.DeleteDate;
        Field IDeleteLogRow.DeleteUserIdField => fields.DeleteUserId;
        DateTimeField IInsertDateRow.InsertDateField => fields.InsertDate;
        Field IInsertUserIdRow.InsertUserIdField => fields.InsertUserId;
        DateTimeField IUpdateDateRow.UpdateDateField => fields.UpdateDate;
        Field IUpdateUserIdRow.UpdateUserIdField => fields.UpdateUserId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public DateTimeField DeleteDate = null!;
            public Int32Field DeleteUserId = null!;
            public DateTimeField InsertDate = null!;
            public Int32Field InsertUserId = null!;
            public DateTimeField UpdateDate = null!;
            public Int32Field UpdateUserId = null!;
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task An_Update_Cant_Delete_Undelete_Or_Change_A_Deleted_Record(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(DeleteLogRow));
        await services.Create(new DeleteLogRow { Name = "a" });

        await Assert.ThrowsAsync<ValidationError>(() => services.Update(1, new DeleteLogRow { DeleteDate = DateTime.Now }));
        await services.Update(1, new DeleteLogRow { Name = "b", DeleteDate = null });

        await services.Delete<DeleteLogRow>(1);
        await Assert.ThrowsAsync<ValidationError>(() => services.Update(1, new DeleteLogRow { DeleteDate = null }));
        await Assert.ThrowsAsync<ValidationError>(() => services.Update(1, new DeleteLogRow { Name = "c" }));
        Assert.Equal("b:1", services.Query("SELECT Name, DeleteDate IS NOT NULL FROM DeleteLog"));

        await services.Undelete<DeleteLogRow>(1);
        await services.Update(1, new DeleteLogRow { Name = "c" });
        Assert.Equal("c:0", services.Query("SELECT Name, DeleteDate IS NOT NULL FROM DeleteLog"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Request_Doesnt_Set_The_Insert_And_Update_Fields(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(DeleteLogRow));
        services.UserId = "5";
        await services.Create(new DeleteLogRow { Name = "a", InsertUserId = 9, InsertDate = new(2001, 1, 1), UpdateUserId = 9, UpdateDate = new(2001, 1, 1) });
        Assert.Equal("5:0:null:null", services.Query("SELECT InsertUserId, InsertDate < '2002', UpdateUserId, UpdateDate FROM DeleteLog"));

        await services.Update(1, new DeleteLogRow { Name = "b", InsertUserId = 9, InsertDate = new(2001, 1, 1), UpdateUserId = 9 });
        Assert.Equal("b:5:0:5", services.Query("SELECT Name, InsertUserId, InsertDate < '2002', UpdateUserId FROM DeleteLog"));
    }
}
