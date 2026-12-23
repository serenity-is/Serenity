using System.Threading;

namespace Serenity.Services;

public class ValidateParentBehaviorTests
{
    [TableName("Parents")]
    [ReadPermission(SpecialPermissionKeys.Public)]
    private class ParentRow : Row<ParentRow.RowFields>, IIdRow, IIsActiveRow
    {
        [Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

        public Int16Field IsActiveField => fields.IsActive;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public Int16Field IsActive = null!;
        }
    }

    [TableName("Children")]
    [ReadPermission(SpecialPermissionKeys.Public)]
    private class ChildRow : Row<ChildRow.RowFields>, IIdRow, IParentIdRow
    {
        [Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [ForeignKey(typeof(ParentRow))]
        public int? ParentId { get => fields.ParentId[this]; set => fields.ParentId[this] = value; }

        public Field ParentIdField => fields.ParentId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public Int32Field ParentId = null!;
        }
    }

    [TableName("Parents")]
    [ReadPermission(SpecialPermissionKeys.Public)]
    private class FlaggedParentRow : Row<FlaggedParentRow.RowFields>, IIdRow, IIsDeletedRow
    {
        [Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public bool? IsDeleted { get => fields.IsDeleted[this]; set => fields.IsDeleted[this] = value; }

        public BooleanField IsDeletedField => fields.IsDeleted;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public BooleanField IsDeleted = null!;
        }
    }

    [TableName("Parents")]
    [ReadPermission(SpecialPermissionKeys.Public)]
    private class DatedParentRow : Row<DatedParentRow.RowFields>, IIdRow, IDeleteLogRow
    {
        [Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public DateTime? DeleteDate { get => fields.DeleteDate[this]; set => fields.DeleteDate[this] = value; }

        public int? DeleteUserId { get => fields.DeleteUserId[this]; set => fields.DeleteUserId[this] = value; }

        public DateTimeField DeleteDateField => fields.DeleteDate;

        public Field DeleteUserIdField => fields.DeleteUserId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public DateTimeField DeleteDate = null!;
            public Int32Field DeleteUserId = null!;
        }
    }

    private sealed class FakeRowTypeRegistry(params Type[] rowTypes) : IRowTypeRegistry
    {
        public IEnumerable<Type> AllRowTypes => rowTypes;
        public IEnumerable<Type> ByConnectionKey(string connectionKey) => rowTypes;
    }

    private static ValidateParentBehavior CreateBehavior()
    {
        return new ValidateParentBehavior(new FakeRowTypeRegistry(typeof(ParentRow)),
            NullTextLocalizer.Instance);
    }

    private static MockSaveHandler<ChildRow> CreateHandler(MockDbConnection connection,
        bool isCreate, ChildRow row, ChildRow old = null)
    {
        return new MockSaveHandler<ChildRow>
        {
            Row = row,
            Old = old,
            IsCreate = isCreate,
            IsUpdate = !isCreate,
            Connection = connection,
            UnitOfWork = new MockUnitOfWork(connection)
        };
    }

    [Fact]
    public void OnValidateRequest_Sync_ParentNotDeleted_Passes()
    {
        var behavior = CreateBehavior();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args =>
            {
                Assert.False(args.IsAsync);
                return new MockDbDataReader();
            });
        var handler = CreateHandler(connection, true, new ChildRow { ParentId = 1 });

        behavior.OnValidateRequest(handler);

        Assert.Single(connection.ExecuteReaderCalls);
        Assert.False(connection.ExecuteReaderCalls[0].IsAsync);
    }

    [Fact]
    public async Task OnValidateRequestAsync_Async_ParentNotDeleted_Passes()
    {
        var behavior = CreateBehavior();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args =>
            {
                Assert.True(args.IsAsync);
                return new MockDbDataReader();
            });
        var handler = CreateHandler(connection, true, new ChildRow { ParentId = 1 });

        await behavior.OnValidateRequestAsync(handler, CancellationToken.None);

        Assert.Single(connection.ExecuteReaderCalls);
        Assert.True(connection.ExecuteReaderCalls[0].IsAsync);
    }

    [Fact]
    public void OnValidateRequest_Sync_ParentDeleted_Throws()
    {
        var behavior = CreateBehavior();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args =>
            {
                Assert.False(args.IsAsync);
                return new MockDbDataReader(new { Value = 1 });
            });
        var handler = CreateHandler(connection, true, new ChildRow { ParentId = 1 });

        Assert.Throws<ValidationError>(() => behavior.OnValidateRequest(handler));
    }

    [Fact]
    public async Task OnValidateRequestAsync_Async_ParentDeleted_Throws()
    {
        var behavior = CreateBehavior();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args =>
            {
                Assert.True(args.IsAsync);
                return new MockDbDataReader(new { Value = 1 });
            });
        var handler = CreateHandler(connection, true, new ChildRow { ParentId = 1 });

        await Assert.ThrowsAsync<ValidationError>(
            () => behavior.OnValidateRequestAsync(handler, CancellationToken.None));
    }

    [Theory]
    [InlineData(typeof(ParentRow), "T0.[IsActive] < @p2")]
    [InlineData(typeof(FlaggedParentRow), "NOT ((T0.[IsDeleted] IS NULL OR (T0.[IsDeleted] = @p2)))")]
    [InlineData(typeof(DatedParentRow), "NOT (T0.[DeleteDate] IS NULL)")]
    public void OnValidateRequest_Looks_For_A_Deleted_Parent(Type parentType, string condition)
    {
        var behavior = new ValidateParentBehavior(new FakeRowTypeRegistry(parentType), NullTextLocalizer.Instance);
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => new MockDbDataReader());
        var handler = CreateHandler(connection, true, new ChildRow { ParentId = 1 });

        behavior.OnValidateRequest(handler);

        var sql = Normalize.Sql(Assert.Single(connection.ExecuteReaderCalls).CommandText);
        Assert.True(sql.Contains(condition, StringComparison.Ordinal), sql);
    }

    [Fact]
    public void OnValidateRequest_Sync_UpdateWithSameParent_SkipsQuery()
    {
        var behavior = CreateBehavior();
        using var connection = new MockDbConnection();
        var handler = CreateHandler(connection, false, new ChildRow { ParentId = 1 },
            old: new ChildRow { ParentId = 1 });

        behavior.OnValidateRequest(handler);

        Assert.Empty(connection.ExecuteReaderCalls);
    }

    [Fact]
    public void OnValidateRequest_Sync_NoParentId_SkipsQuery()
    {
        var behavior = CreateBehavior();
        using var connection = new MockDbConnection();
        var handler = CreateHandler(connection, true, new ChildRow { ParentId = null });

        behavior.OnValidateRequest(handler);

        Assert.Empty(connection.ExecuteReaderCalls);
    }
}
