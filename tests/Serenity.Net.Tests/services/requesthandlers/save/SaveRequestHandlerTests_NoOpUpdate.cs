namespace Serenity.Services;

public class SaveRequestHandlerTests_NoOpUpdate
{
    private static IRequestContext Context() => new NullRequestContext().WithPermissions(_ => true);

    [ReadPermission(SpecialPermissionKeys.Public)]
    private class NoOpRow : Row<NoOpRow.RowFields>, IIdRow
    {
        [IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id;
            public StringField Name;

            public RowFields()
            {
                Id = new Int32Field(this, "Id");
                Name = new StringField(this, "Name");
            }
        }
    }

    private class SyncHandler(IRequestContext context) :
        SaveRequestHandler<NoOpRow, SaveRequest<NoOpRow>, SaveResponse>(context)
    {
    }

    private class AsyncHandler(IRequestContext context) :
        SaveRequestHandlerAsync<NoOpRow, SaveRequest<NoOpRow>, SaveResponse>(context)
    {
    }

    [Fact]
    public void Update_With_No_Assigned_Fields_Returns_EntityId_From_Old()
    {
        bool executed = false;
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(new { Id = 5, Name = "Old" }))
            .OnDbCommandExecuteNonQuery(_ =>
            {
                executed = true;
                return 1;
            });

        var response = new SyncHandler(Context()).Update(new MockUnitOfWork(connection),
            new SaveRequest<NoOpRow> { EntityId = 5, Entity = new NoOpRow() });

        Assert.False(executed);
        Assert.Equal(5, response.EntityId);
    }

    [Fact]
    public async Task UpdateAsync_With_No_Assigned_Fields_Returns_EntityId_From_Old()
    {
        bool executed = false;
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(new { Id = 5, Name = "Old" }))
            .OnDbCommandExecuteNonQuery(_ =>
            {
                executed = true;
                return 1;
            });

        var response = await new AsyncHandler(Context()).UpdateAsync(new MockUnitOfWork(connection),
            new SaveRequest<NoOpRow> { EntityId = 5, Entity = new NoOpRow() },
            TestContext.Current.CancellationToken);

        Assert.False(executed);
        Assert.Equal(5, response.EntityId);
    }

    /// <summary>A row with nothing but its ID, e.g. of a table of codes.</summary>
    [ReadPermission(SpecialPermissionKeys.Public), TableName("Codes")]
    private class CodeRow : Row<CodeRow.RowFields>, IIdRow
    {
        [IdProperty, PrimaryKey, Size(3), NotNull]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField Code = null!;
        }
    }

    private class CodeHandler(IRequestContext context) :
        SaveRequestHandler<CodeRow, SaveRequest<CodeRow>, SaveResponse>(context)
    {
    }

    private class CodeAsyncHandler(IRequestContext context) :
        SaveRequestHandlerAsync<CodeRow, SaveRequest<CodeRow>, SaveResponse>(context)
    {
    }

    private sealed class CodeDb : MemoryDbBase
    {
        public CodeDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("NoOpUpdateTests_");
            this.CreateTable<CodeRow.RowFields>();
            using var connection = Open();
            connection.Insert(new CodeRow { Code = "EUR" });
        }

        public IDbConnection Open() => NewByKey("Default");
    }

    [Theory]
    [InlineData("EUR")]
    [InlineData("USD")]
    public void Update_With_Only_The_Id_Assigned_Saves_A_Changed_Id_And_Skips_An_Unchanged_One(string code)
    {
        using var db = new CodeDb();
        using var connection = db.Open();
        using (var uow = new UnitOfWork(connection))
        {
            var response = new CodeHandler(Context()).Update(uow,
                new SaveRequest<CodeRow> { EntityId = "EUR", Entity = new CodeRow { Code = code } });
            uow.Commit();
            Assert.Equal(code, response.EntityId);
        }

        Assert.Equal(code, Assert.Single(connection.List<CodeRow>()).Code);
    }

    [Theory]
    [InlineData("EUR")]
    [InlineData("USD")]
    public async Task UpdateAsync_With_Only_The_Id_Assigned_Saves_A_Changed_Id_And_Skips_An_Unchanged_One(string code)
    {
        using var db = new CodeDb();
        using var connection = db.Open();
        using (var uow = new UnitOfWork(connection))
        {
            var response = await new CodeAsyncHandler(Context()).UpdateAsync(uow,
                new SaveRequest<CodeRow> { EntityId = "EUR", Entity = new CodeRow { Code = code } },
                TestContext.Current.CancellationToken);
            uow.Commit();
            Assert.Equal(code, response.EntityId);
        }

        Assert.Equal(code, Assert.Single(connection.List<CodeRow>()).Code);
    }
}
