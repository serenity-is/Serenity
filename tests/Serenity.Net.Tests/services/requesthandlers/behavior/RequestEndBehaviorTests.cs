namespace Serenity.Services;

public class RequestEndBehaviorTests
{
    [TableName("EndRows")]
    [ReadPermission(SpecialPermissionKeys.Public), ModifyPermission(SpecialPermissionKeys.Public)]
    private class EndRow : Row<EndRow.RowFields>, IIdRow, IIsDeletedRow
    {
        [Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public bool? IsDeleted { get => fields.IsDeleted[this]; set => fields.IsDeleted[this] = value; }

        BooleanField IIsDeletedRow.IsDeletedField => fields.IsDeleted;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public BooleanField IsDeleted = null!;
        }
    }

    private sealed class EndBehavior(string? failAt) : ISaveBehaviorSync, IDeleteBehaviorSync, IUndeleteBehaviorSync, IRequestEndBehavior
    {
        public List<string> Calls { get; } = [];

        private void Call(string name)
        {
            Calls.Add(name);
            if (name == failAt)
                throw new InvalidOperationException(name);
        }

        public void OnValidateRequest(ISaveRequestHandler handler) => Call("Validate");
        public void OnReturn(ISaveRequestHandler handler) => Call("Return");
        public void OnValidateRequest(IDeleteRequestHandler handler) => Call("Validate");
        public void OnReturn(IDeleteRequestHandler handler) => Call("Return");
        public void OnValidateRequest(IUndeleteRequestHandler handler) => Call("Validate");
        public void OnReturn(IUndeleteRequestHandler handler) => Call("Return");
        public void OnRequestEnd(object handler, bool succeeded) => Calls.Add("End:" + handler.GetType().Name.Split('`')[0] + ":" + succeeded);
    }

    private static async Task<List<string>> Run(string? failAt, Func<IRequestContext, IUnitOfWork, Task> action, bool deleted = false)
    {
        var behavior = new EndBehavior(failAt);
        var context = new NullRequestContext(new MockBehaviorProvider((_, _, _) => new object[] { behavior })).WithPermissions(_ => true);
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(new { Id = 1, Name = "X", IsDeleted = deleted }))
            .InterceptExecuteNonQuery(args => 1);
        var uow = new MockUnitOfWork(connection);
        if (failAt == null)
            await action(context, uow);
        else
            Assert.Equal(failAt, (await Assert.ThrowsAsync<InvalidOperationException>(() => action(context, uow))).Message);
        return behavior.Calls;
    }

    public static TheoryData<string, bool> Handlers => new()
    {
        { "SaveRequestHandler", false }, { "SaveRequestHandlerAsync", false },
        { "DeleteRequestHandler", false }, { "DeleteRequestHandlerAsync", false },
        // the record is already deleted, and not deleted
        { "DeleteRequestHandler", true }, { "DeleteRequestHandlerAsync", true },
        { "UndeleteRequestHandler", true }, { "UndeleteRequestHandlerAsync", true },
        { "UndeleteRequestHandler", false }, { "UndeleteRequestHandlerAsync", false }
    };

    private static async Task Process(string handler, IRequestContext context, IUnitOfWork uow)
    {
        var save = new SaveRequest<EndRow> { EntityId = 1, Entity = new EndRow { Name = "Y" } };
        switch (handler)
        {
            case "SaveRequestHandler": new SaveRequestHandler<EndRow>(context).Update(uow, save); break;
            case "SaveRequestHandlerAsync": await new SaveRequestHandlerAsync<EndRow>(context).UpdateAsync(uow, save); break;
            case "DeleteRequestHandler": new DeleteRequestHandler<EndRow>(context).Delete(uow, new() { EntityId = 1 }); break;
            case "DeleteRequestHandlerAsync": await new DeleteRequestHandlerAsync<EndRow>(context).DeleteAsync(uow, new() { EntityId = 1 }); break;
            case "UndeleteRequestHandler": new UndeleteRequestHandler<EndRow>(context).Undelete(uow, new() { EntityId = 1 }); break;
            default: await new UndeleteRequestHandlerAsync<EndRow>(context).UndeleteAsync(uow, new() { EntityId = 1 }); break;
        }
    }

    [Theory]
    [MemberData(nameof(Handlers))]
    public async Task Is_Called_Once_Last_When_The_Request_Succeeds(string handler, bool deleted)
    {
        var calls = await Run(null, (context, uow) => Process(handler, context, uow), deleted);
        Assert.Equal(["Validate", "Return", "End:" + handler + ":True"], calls);
    }

    [Theory]
    [MemberData(nameof(Handlers))]
    public async Task Is_Called_When_A_Step_Before_Or_After_The_Command_Fails(string handler, bool deleted)
    {
        Assert.Equal(["Validate", "End:" + handler + ":False"],
            await Run("Validate", (context, uow) => Process(handler, context, uow), deleted));
        Assert.Equal(["Validate", "Return", "End:" + handler + ":False"],
            await Run("Return", (context, uow) => Process(handler, context, uow), deleted));
    }
}
