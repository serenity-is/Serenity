namespace Serenity.Data;

public class WrappedTransactionTests
{
    private static (WrappedConnection, MockDbConnection) GetWrapped()
    {
        var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance };
        var wrapped = new WrappedConnection(connection, SqlServer2012Dialect.Instance);
        return (wrapped, connection);
    }

    [Fact]
    public void Commit_DetachesTransaction()
    {
        var (wrapped, _) = GetWrapped();
        var transaction = wrapped.BeginTransaction();

        Assert.Same(transaction, wrapped.CurrentTransaction);
        transaction.Commit();
        Assert.Null(wrapped.CurrentTransaction);
    }

    [Fact]
    public void Rollback_DetachesTransaction()
    {
        var (wrapped, _) = GetWrapped();

        var transaction = wrapped.BeginTransaction();
        transaction.Rollback();

        Assert.Null(wrapped.CurrentTransaction);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Committed_OccursOnce_AfterTheTransactionIsDetached(bool async)
    {
        var (wrapped, _) = GetWrapped();
        var transaction = (WrappedTransaction)wrapped.BeginTransaction();
        var calls = 0;
        transaction.Committed += () =>
        {
            calls++;
            Assert.Null(wrapped.CurrentTransaction);
        };

        Assert.Equal(0, calls);
        if (async)
            await transaction.CommitAsync(TestContext.Current.CancellationToken);
        else
            transaction.Commit();
        Assert.Equal(1, calls);
        transaction.Dispose();
        Assert.Equal(1, calls);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Committed_DoesNotOccur_WithoutACommit(bool rollback)
    {
        var (wrapped, _) = GetWrapped();
        var transaction = (WrappedTransaction)wrapped.BeginTransaction();
        transaction.Committed += () => Assert.Fail("It is not committed.");
        if (rollback)
            transaction.Rollback();
        transaction.Dispose();
    }

    [Fact]
    public void Committed_OccursWithTheUnitOfWork()
    {
        var (wrapped, _) = GetWrapped();
        var calls = new List<string>();
        using (var uow = new UnitOfWork(wrapped))
        {
            ((WrappedTransaction)wrapped.CurrentTransaction).Committed += () => calls.Add("transaction");
            uow.OnCommit += () => calls.Add("uow");
            uow.Commit();
        }

        Assert.Equal(["transaction", "uow"], calls);
    }

    [Fact]
    public void IsolationLevel_DelegatesToActual()
    {
        var (wrapped, _) = GetWrapped();

        var transaction = (WrappedTransaction)wrapped.BeginTransaction(IsolationLevel.ReadCommitted);

        Assert.Equal(transaction.ActualTransaction.IsolationLevel, transaction.IsolationLevel);
    }

    [Fact]
    public void Dispose_DetachesActualTransaction()
    {
        var (wrapped, connection) = GetWrapped();

        var transaction = (WrappedTransaction)wrapped.BeginTransaction();
        _ = transaction.ActualTransaction;

        transaction.Dispose();

        Assert.Null(wrapped.GetCurrentActualTransaction());
        connection.Dispose();
        wrapped.Dispose();
    }

    [Fact]
    public void DisposeAsync_DetachesActualTransaction()
    {
        var (wrapped, connection) = GetWrapped();

        var transaction = wrapped.BeginTransaction();
        transaction.DisposeAsync();

        Assert.Null(wrapped.GetCurrentActualTransaction());
        connection.Dispose();
        wrapped.Dispose();
    }

    [Fact]
    public async Task CommitAsync_OnDbTransactionDetector()
    {
        var (wrapped, connection) = GetWrapped();

        var transaction = wrapped.BeginTransaction();
        await transaction.CommitAsync(TestContext.Current.CancellationToken);

        Assert.Null(wrapped.CurrentTransaction);
        connection.Dispose();
        wrapped.Dispose();
    }

    [Fact]
    public async Task RollbackAsync_Works()
    {
        var (wrapped, connection) = GetWrapped();

        var transaction = wrapped.BeginTransaction();
        await transaction.RollbackAsync(TestContext.Current.CancellationToken);

        Assert.Null(wrapped.CurrentTransaction);
        connection.Dispose();
        wrapped.Dispose();
    }
}
