namespace Serenity.Services;

public class DisplayOrderDatabaseTests
{
    [ConnectionKey("Default"), TableName("Node"), ReadPermission(SpecialPermissionKeys.Public)]
    private class NodeRow : Row<NodeRow.RowFields>, IIdRow, IDisplayOrderRow, IParentIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public int? ParentId { get => fields.ParentId[this]; set => fields.ParentId[this] = value; }

        public int? DisplayOrder { get => fields.DisplayOrder[this]; set => fields.DisplayOrder[this] = value; }

        Int32Field IDisplayOrderRow.DisplayOrderField => fields.DisplayOrder;

        Field IParentIdRow.ParentIdField => fields.ParentId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int32Field ParentId = null!;
            public Int32Field DisplayOrder = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Parent"), ReadPermission(SpecialPermissionKeys.Public)]
    private class ParentRow : Row<ParentRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotMapped, MasterDetailRelation("ParentId")]
        public List<NodeRow>? Nodes { get => fields.Nodes[this]; set => fields.Nodes[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public RowListField<NodeRow> Nodes = null!;
        }
    }

    [ConnectionKey("Default"), TableName("LoggedNode"), ReadPermission(SpecialPermissionKeys.Public)]
    private class LoggedNodeRow : Row<LoggedNodeRow.RowFields>, IIdRow, IDisplayOrderRow, IDeleteLogRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public int? DisplayOrder { get => fields.DisplayOrder[this]; set => fields.DisplayOrder[this] = value; }

        public DateTime? DeleteDate { get => fields.DeleteDate[this]; set => fields.DeleteDate[this] = value; }

        public int? DeleteUserId { get => fields.DeleteUserId[this]; set => fields.DeleteUserId[this] = value; }

        Int32Field IDisplayOrderRow.DisplayOrderField => fields.DisplayOrder;

        DateTimeField IDeleteLogRow.DeleteDateField => fields.DeleteDate;

        Field IDeleteLogRow.DeleteUserIdField => fields.DeleteUserId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int32Field DisplayOrder = null!;
            public DateTimeField DeleteDate = null!;
            public Int32Field DeleteUserId = null!;
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Record_Moved_To_Another_Parent_Is_Placed_At_The_End(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(NodeRow));
        services.Execute("INSERT INTO Node (Name, ParentId, DisplayOrder) VALUES ('a1', 1, 1), ('a2', 1, 2), ('a3', 1, 3), ('b1', 2, 1), ('b2', 2, 2)");

        await services.Update(1, new NodeRow { ParentId = 2 });

        Assert.Equal("1:a2:1 1:a3:2 2:b1:1 2:b2:2 2:a1:3", services.Query("SELECT ParentId, Name, DisplayOrder FROM Node ORDER BY ParentId, DisplayOrder"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Record_Moved_To_Another_Parent_With_A_New_Order_Is_Placed_There(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(NodeRow));
        services.Execute("INSERT INTO Node (Name, ParentId, DisplayOrder) VALUES ('a1', 1, 1), ('a2', 1, 2), ('a3', 1, 3), ('b1', 2, 1), ('b2', 2, 2)");

        await services.Update(3, new NodeRow { ParentId = 2, DisplayOrder = 1 });

        Assert.Equal("1:a1:1 1:a2:2 2:a3:1 2:b1:2 2:b2:3", services.Query("SELECT ParentId, Name, DisplayOrder FROM Node ORDER BY ParentId, DisplayOrder"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Clearing_The_Order_Places_The_Record_At_The_End(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(NodeRow));
        services.Execute("INSERT INTO Node (Name, ParentId, DisplayOrder) VALUES ('a1', 1, 1), ('a2', 1, 2), ('a3', 1, 3), ('b1', 2, 1), ('b2', 2, 2)");

        await services.Update(1, new NodeRow { DisplayOrder = null });

        Assert.Equal("1:a2:1 1:a3:2 1:a1:3 2:b1:1 2:b2:2", services.Query("SELECT ParentId, Name, DisplayOrder FROM Node ORDER BY ParentId, DisplayOrder"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task An_Update_Without_A_New_Order_Changes_No_Order(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(NodeRow));
        services.Execute("INSERT INTO Node (Name, ParentId, DisplayOrder) VALUES ('a1', 1, 1), ('a2', 1, 2), ('a3', 1, 3), ('b1', 2, 1), ('b2', 2, 2)");

        services.Execute("UPDATE Node SET DisplayOrder = 7 WHERE Name = 'a3'");

        await services.Update(1, new NodeRow { Name = "x", ParentId = 1, DisplayOrder = 1 });

        Assert.Equal("1:x:1 1:a2:2 1:a3:7 2:b1:1 2:b2:2", services.Query("SELECT ParentId, Name, DisplayOrder FROM Node ORDER BY ParentId, DisplayOrder"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Records_Without_An_Order_Are_Placed_At_The_End(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(NodeRow));
        services.Execute("INSERT INTO Node (Name, ParentId, DisplayOrder) VALUES ('n1', 1, NULL), ('n2', 1, NULL), ('a', 1, 1), ('b', 1, 2), ('c', 1, 3)");

        await services.Delete<NodeRow>(3);
        Assert.Equal("1:b:1 1:c:2 1:n1:3 1:n2:4", services.Query("SELECT ParentId, Name, DisplayOrder FROM Node ORDER BY ParentId, DisplayOrder"));

        services.Execute("UPDATE Node SET DisplayOrder = NULL WHERE Name = 'n1'");
        await services.Update(5, new NodeRow { DisplayOrder = 1 });
        Assert.Equal("1:c:1 1:b:2 1:n2:3 1:n1:4", services.Query("SELECT ParentId, Name, DisplayOrder FROM Node ORDER BY ParentId, DisplayOrder"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task The_Details_Of_A_Deleted_Record_Are_Not_Ordered_Again(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ParentRow), typeof(NodeRow));
        var id = await services.Create(new ParentRow { Name = "p", Nodes = [.. Enumerable.Range(1, 5).Select(x => new NodeRow { Name = "n" + x })] });
        Assert.Equal("1 2 3 4 5", services.Query("SELECT DisplayOrder FROM Node"));
        services.Commands.Clear();

        await services.Delete<ParentRow>(id);

        Assert.Equal("", services.Query("SELECT Id FROM Node"));
        Assert.DoesNotContain(services.Commands, x => x.Contains("UPDATE"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task The_Details_Left_After_An_Update_Are_Ordered_Again(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ParentRow), typeof(NodeRow));
        var id = await services.Create(new ParentRow { Name = "p", Nodes = [new() { Name = "a" }, new() { Name = "b" }, new() { Name = "c" }] });

        await services.Update(id, new ParentRow { Nodes = [new() { Id = 3 }] });

        Assert.Equal("c:1", services.Query("SELECT Name, DisplayOrder FROM Node"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Records_With_A_Delete_Date_Are_Not_In_The_Order(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(LoggedNodeRow));
        for (var i = 1; i <= 3; i++)
            await services.Create(new LoggedNodeRow { Name = "n" + i });

        await services.Delete<LoggedNodeRow>(1);

        Assert.Equal("n2:1 n3:2", services.Query("SELECT Name, DisplayOrder FROM LoggedNode WHERE DeleteDate IS NULL"));
    }
}
