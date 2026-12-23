using System.Data.Common;
using System.Threading;

namespace Serenity.Data;

public class UnitOfWorkTests
{

    [Fact]
    public void DefaultCtor_Requires_ConnectionArgument()
    {
        Assert.Throws<ArgumentNullException>(() => new UnitOfWork(connection: null));
    }

    [Fact]
    public void DefaultCtor_AutoOpens_And_StartsTransaction()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection); 
    }

    [Fact]
    public void DefaultCtor_StartsTransactionOnly_IfAlreadyOpen()
    {
        using var connection = new UnitOfWorkTestConnection();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
    }

    [Fact]
    public void DeferStartCtor_Requires_ConnectionArgument()
    {
        Assert.Throws<ArgumentNullException>(() => new UnitOfWork(connection: null, deferStart: false));
    }

    [Fact]
    public void DeferStartCtor_AutoOpens_And_StartsTransaction_ForDeferStartFalse()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, deferStart: false);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
    }

    [Fact]
    public void DeferStartCtor_StartsTransactionOnly_IfAlreadyOpen_ForDeferStartFalse()
    {
        using var connection = new UnitOfWorkTestConnection();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection, deferStart: false);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
    }

    [Fact]
    public void DeferStartCtor_DoesNotAutoOpen_IfDeferStartTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.Null(connection.Transaction);
    }

    [Fact]
    public void DeferStartCtor_DoesNotAutoOpen_IfDeferStartTrue_WithStateChange()
    {
        using var connection = new UnitOfWorkTestConnectionWithStateChange();
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.Null(connection.Transaction);
    }

    [Fact]
    public void Commit_WithoutStartedTransaction_FiresOnCommit_And_HasStartedTransactionIsFalse()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, deferStart: true);
        var committed = false;
        uow.OnCommit += () => committed = true;

        Assert.False(uow.HasStartedTransaction);
        uow.Commit();

        // No transaction was ever started, but OnCommit signals operation success.
        Assert.True(committed);
        Assert.False(uow.HasStartedTransaction);
        Assert.Null(connection.Transaction);
    }

    [Fact]
    public void Dispose_WithoutStartedTransaction_FiresOnRollback()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection, deferStart: true);
        var rolledBack = false;
        uow.OnRollback += () => rolledBack = true;

        uow.Dispose();

        Assert.True(rolledBack);
        Assert.False(uow.HasStartedTransaction);
    }

    [Fact]
    public void HasStartedTransaction_IsLatched_And_Visible_From_OnCommit()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection);

        Assert.True(uow.HasStartedTransaction);

        var observedInHandler = false;
        uow.OnCommit += () => observedInHandler = uow.HasStartedTransaction;
        uow.Commit();

        Assert.True(observedInHandler);

        // Latch is never cleared: still true after commit and dispose.
        uow.Dispose();
        Assert.True(uow.HasStartedTransaction);
        Assert.Equal(1, connection.Transaction.DisposeCalls);
    }

    [Fact]
    public void DeferStartCtor_StartsTransaction_IfAlreadyOpen_And_DeferStartTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
    }

    [Fact]
    public void DeferStartCtor_StartsTransaction_IfAlreadyOpen_And_DeferStartTrue_WithStateChangeEvent()
    {
        using var connection = new UnitOfWorkTestConnectionWithStateChange();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
    }

    [Fact]
    public void DeferStartCtor_AutoOpens_And_StartsTransaction_WhenConnectionRead_IfDeferStartTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(1, connection.OpenCalls);
    }

    [Fact]
    public void DeferStartCtor_DoesNot_AutoOpen_IfDeferStartTrue_WithStateChangeEvent()
    {
        using var connection = new UnitOfWorkTestConnectionWithStateChange();
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.Null(connection.Transaction);
        connection.stateChange(connection, new(ConnectionState.Closed, ConnectionState.Connecting));
        Assert.NotNull(connection.stateChange);
        connection.Open();
        Assert.Equal(1, connection.OpenCalls);
        Assert.Null(connection.Transaction);
        connection.stateChange(connection, new(ConnectionState.Closed, ConnectionState.Open));
        Assert.Null(connection.stateChange);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
        Assert.Null(connection.stateChange);
        Assert.Equal(1, connection.OpenCalls);
    }

    [Fact]
    public void DeferStartCtor_StartsTransactionOnly_WhenConnectionRead_IfAlreadyOpen_AndDeferStartTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(0, connection.OpenCalls);
    }

    [Fact]
    public void DeferStartCtor_StartsTransactionOnly_WhenConnectionRead_IfAlreadyOpen_AndDeferStartTrue_WithStateChange()
    {
        using var connection = new UnitOfWorkTestConnection();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(0, connection.OpenCalls);
    }

    [Fact]
    public void IsolationLevelCtor_Requires_ConnectionArgument_WithIsolationLevelConstructor()
    {
        Assert.Throws<ArgumentNullException>(() => new UnitOfWork(connection: null, IsolationLevel.ReadCommitted));
    }

    [InlineData(IsolationLevel.ReadCommitted)]
    [InlineData(IsolationLevel.Serializable)]
    [InlineData(IsolationLevel.RepeatableRead)]
    [Theory]
    public void IsolationLevelCtor_Uses_TheIsolationLevel_Argument(IsolationLevel isolationLevel)
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, isolationLevel);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Equal(isolationLevel, connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
    }

    [Fact]
    public void IsolationLevelCtor_Ignores_IsolationLevel_Unspecified()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, IsolationLevel.Unspecified);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
    }

    [Fact]
    public void IsolationLevelCtor_AutoOpens_And_StartsTransaction_ForDeferStartFalse()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, IsolationLevel.ReadCommitted, deferStart: false);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Equal(IsolationLevel.ReadCommitted, connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
    }

    [Fact]
    public void IsolationLevelCtor_StartsTransactionOnly_IfAlreadyOpen_ForDeferStartFalse()
    {
        using var connection = new UnitOfWorkTestConnection();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection, IsolationLevel.ReadCommitted, deferStart: false);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Equal(IsolationLevel.ReadCommitted, connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
    }

    [Fact]
    public void IsolationLevelCtor_DoesNotAutoOpen_IfDeferStartTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, IsolationLevel.ReadCommitted, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.Null(connection.Transaction);
    }

    [Fact]
    public void IsolationLevelCtor_StartsTransaction_IfAlreadyOpen_And_DeferStartTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        connection.State = ConnectionState.Open;
        using var uow = new UnitOfWork(connection, IsolationLevel.ReadCommitted, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Equal(IsolationLevel.ReadCommitted, connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
    }

    [Fact]
    public void IsolationLevelCtor_AutoOpens_And_StartsTransaction_WhenConnectionRead_IfDeferStartTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        using var uow = new UnitOfWork(connection, IsolationLevel.ReadCommitted, deferStart: true);
        Assert.Equal(0, connection.OpenCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(1, connection.OpenCalls);
        Assert.Equal(IsolationLevel.ReadCommitted, connection.BeginTransactionLevel);
        Assert.NotNull(connection.Transaction);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        Assert.NotNull(uow.Connection);
        Assert.Equal(1, connection.OpenCalls);
    }

    [Fact]
    public void WhenDeferIsTrue_DoesNot_TryToOpenConnection_After_DisposeIsCalled()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection, deferStart: true);
        try
        {
            Assert.Equal(0, connection.OpenCalls);
        }
        finally
        {
            uow.Dispose();
        }
        Assert.NotNull(uow.Connection);
        Assert.Equal(0, connection.OpenCalls);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.Null(connection.Transaction);
        Assert.NotNull(uow.Connection);
        Assert.Equal(0, connection.OpenCalls);
    }

    [Fact]
    public void WhenDeferIsFalse_DoesNot_TryToOpenConnection_After_DisposeIsCalled()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection, deferStart: false);
        try
        {
            Assert.Equal(1, connection.OpenCalls);
            Assert.NotNull(connection.Transaction);
            Assert.Null(connection.BeginTransactionLevel);
        }
        finally
        {
            uow.Dispose();
        }
        connection.State = ConnectionState.Closed;
        Assert.NotNull(uow.Connection);
        Assert.Equal(1, connection.OpenCalls);
        Assert.NotNull(connection.Transaction);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.NotNull(uow.Connection);
        Assert.Equal(1, connection.OpenCalls);
    }

    [Fact]
    public void DoesNot_TryToDispose_Transaction_Twice()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        try
        {
            Assert.Equal(1, connection.OpenCalls);
            Assert.NotNull(connection.Transaction);
            Assert.Null(connection.BeginTransactionLevel);
        }
        finally
        {
            uow.Dispose();
        }
        Assert.Equal(1, connection.Transaction.DisposeCalls);
        uow.Dispose();
        Assert.Equal(1, connection.Transaction.DisposeCalls);
    }

    [Fact]
    public void DoesNot_Call_OnCommit_When_Disposed_WithoutCommit()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        int onCommitCalls = 0;
        try
        {
            uow.OnCommit += () => onCommitCalls++;
            Assert.Equal(1, connection.OpenCalls);
            Assert.NotNull(connection.Transaction);
            Assert.Null(connection.BeginTransactionLevel);
        }
        finally
        {
            uow.Dispose();
        }
        Assert.Equal(0, onCommitCalls);
        uow.Dispose();
        Assert.Equal(0, onCommitCalls);
    }

    [Fact]
    public void DoesNot_Call_OnCommit_When_Commit_NotCalled()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        int onCommitCalls = 0;
        uow.OnCommit += () => onCommitCalls++;
        Assert.Equal(1, connection.OpenCalls);
        Assert.NotNull(connection.Transaction);
        Assert.Null(connection.BeginTransactionLevel);
        uow = null;
        GC.Collect();
        Assert.Equal(0, onCommitCalls);
    }

    [Fact]
    public void DoesNotCall_Rollback_When_Commit_NotCalled_And_GarbageCollected_WithoutDispose()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        int rollbackCalls = 0;
        uow.OnRollback += () => rollbackCalls++;
        Assert.Equal(1, connection.OpenCalls);
        Assert.NotNull(connection.Transaction);
        Assert.Null(connection.BeginTransactionLevel);
        uow = null;
        GC.Collect();
        Assert.Equal(0, rollbackCalls);
    }

    [Fact]
    public void Calls_Rollback_When_Disposed_But_NotAgain_When_GarbageCollected()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        int rollbackCalls = 0;
        uow.OnRollback += () => rollbackCalls++;
        Assert.Equal(1, connection.OpenCalls);
        Assert.NotNull(connection.Transaction);
        Assert.Null(connection.BeginTransactionLevel);
        uow.Dispose();
        Assert.Equal(1, rollbackCalls);
        uow = null;
        GC.Collect();
        Assert.Equal(1, rollbackCalls);
    }

    [Fact]
    public void Dispose_Calls_Rollback_Even_When_Transaction_Dispose_Raises_An_Error()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        int rollbackCalls = 0;
        uow.OnRollback += () => rollbackCalls++;
        Assert.Equal(1, connection.OpenCalls);
        Assert.NotNull(connection.Transaction);
        Assert.Null(connection.BeginTransactionLevel);
        connection.Transaction.ThrowOnDispose = true;
        connection.Transaction.ThrowOnRollback = true;
        Assert.Throws<NotImplementedException>(uow.Dispose);
        Assert.Equal(1, rollbackCalls);
        Assert.Equal(1, connection.Transaction.DisposeCalls);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        uow.Dispose();
        Assert.Equal(1, rollbackCalls);
    }

    [Fact]
    public void Commit_Raises_Error_If_Already_Committed()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        uow.Commit();
        Assert.Equal(1, connection.Transaction?.CommitCalls);
        Assert.Equal(1, connection.Transaction?.DisposeCalls);
        Assert.Throws<InvalidOperationException>(uow.Commit);
        Assert.Equal(1, connection.Transaction?.CommitCalls);
        Assert.Equal(1, connection.Transaction?.DisposeCalls);
    }

    private class FailingOpenConnection : UnitOfWorkTestConnection
    {
        public Exception OpenError { get; } = new InvalidOperationException("cannot open");

        public override void Open()
        {
            throw OpenError;
        }
    }

    [Fact]
    public void Deferred_ConnectionRead_Throws_When_Open_Fails_And_Keeps_Throwing()
    {
        using var connection = new FailingOpenConnection();
        var uow = new UnitOfWork(connection, deferStart: true);
        var first = Assert.ThrowsAny<Exception>(() => uow.Connection);
        Assert.Same(connection.OpenError, first.InnerException ?? first);
        var second = Assert.Throws<InvalidOperationException>(() => uow.Connection);
        Assert.Same(connection.OpenError, second.InnerException);
        Assert.True(uow.Initialized);
    }

    [Fact]
    public void Deferred_Commit_Throws_When_Initialization_Failed()
    {
        using var connection = new FailingOpenConnection();
        var uow = new UnitOfWork(connection, deferStart: true);
        Assert.ThrowsAny<Exception>(() => uow.Connection);
        var ex = Assert.Throws<InvalidOperationException>(uow.Commit);
        Assert.Same(connection.OpenError, ex.InnerException);
    }

    [Fact]
    public void Commit_DoesNot_Raise_Error_If_DeferStartTrue_AndTransactionNotStarted()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection, deferStart: true);
        uow.Commit();
        Assert.Null(connection.Transaction);
    }

    [Fact]
    public void Commit_Calls_OnCommit_EvenIf_TransactionNotStarted_WhenDeferStartIsTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection, deferStart: true);
        var commitCalls = 0;
        var rollbackCalls = 0;
        uow.OnCommit += () => commitCalls++;
        uow.OnRollback += () => rollbackCalls++;
        uow.Commit();
        Assert.Null(connection.Transaction);
        Assert.Equal(1, commitCalls);
        Assert.Equal(0, rollbackCalls);
        uow.Dispose();
        Assert.Equal(1, commitCalls);
        Assert.Equal(0, rollbackCalls);
    }

    [Fact]
    public void Commit_DoesNotCall_OnCommit_When_Transaction_Commit_Raises_An_Error()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        int commitCalls = 0;
        int rollbackCalls = 0;
        uow.OnCommit += () => commitCalls++;
        uow.OnRollback += () => rollbackCalls++;
        Assert.Equal(1, connection.OpenCalls);
        Assert.NotNull(connection.Transaction);
        Assert.Null(connection.BeginTransactionLevel);
        connection.Transaction.ThrowOnCommit = true;
        Assert.Throws<NotImplementedException>(uow.Commit);
        Assert.Equal(0, commitCalls);
        Assert.Equal(0, rollbackCalls);
        Assert.Equal(1, connection.Transaction.CommitCalls);
        Assert.Equal(0, connection.Transaction.DisposeCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        uow.Dispose();
        Assert.Equal(0, commitCalls);
        Assert.Equal(1, rollbackCalls);
        Assert.Equal(1, connection.Transaction.CommitCalls);
        Assert.Equal(1, connection.Transaction.DisposeCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
    }

    [Fact]
    public void Commit_DoesNotCall_OnRollback_When_OnCommitCallback_Throws_An_Error()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        int rollbackCalls = 0;
        uow.OnCommit += () => throw new NotImplementedException();
        uow.OnRollback += () => rollbackCalls++;
        Assert.Equal(1, connection.OpenCalls);
        Assert.NotNull(connection.Transaction);
        Assert.Null(connection.BeginTransactionLevel);
        Assert.Throws<NotImplementedException>(uow.Commit);
        Assert.Equal(0, rollbackCalls);
        Assert.Equal(1, connection.Transaction.CommitCalls);
        Assert.Equal(1, connection.Transaction.DisposeCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
        uow.Dispose();
        Assert.Equal(0, rollbackCalls);
        Assert.Equal(1, connection.Transaction.CommitCalls);
        Assert.Equal(1, connection.Transaction.DisposeCalls);
        Assert.Equal(0, connection.Transaction.RollbackCalls);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Commit_Calls_All_Handlers_And_Throws_The_First_Error(bool async)
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        var calls = new List<string>();
        uow.OnCommit += () => { calls.Add("first"); throw new NotImplementedException(); };
        uow.OnCommit += () => { calls.Add("second"); throw new NotSupportedException(); };
        uow.OnCommit += () => calls.Add("third");

        await Assert.ThrowsAsync<NotImplementedException>(async () =>
        {
            if (async)
                await uow.CommitAsync(TestContext.Current.CancellationToken);
            else
                uow.Commit();
        });

        Assert.Equal(["first", "second", "third"], calls);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Commit_Is_Done_When_A_Handler_Of_The_Transaction_Throws(bool async)
    {
        using var connection = new WrappedConnection(new MockDbConnection(), SqlServer2012Dialect.Instance);
        var uow = new UnitOfWork(connection);
        var calls = new List<string>();
        ((WrappedTransaction)connection.CurrentTransaction!).Committed += () => throw new NotImplementedException();
        uow.OnCommit += () => calls.Add("commit");
        uow.OnRollback += () => calls.Add("rollback");

        await Assert.ThrowsAsync<NotImplementedException>(async () =>
        {
            if (async)
                await uow.CommitAsync(TestContext.Current.CancellationToken);
            else
                uow.Commit();
        });

        uow.Dispose();
        Assert.Equal(["commit"], calls);
    }

    [Fact]
    public async Task Commit_Throws_After_Dispose()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        uow.Dispose();
        Assert.Throws<ObjectDisposedException>(uow.Commit);
        await Assert.ThrowsAsync<ObjectDisposedException>(() => uow.CommitAsync(TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task CommitAsync_Uses_DbTransaction_CommitAsync()
    {
        using var connection = new UnitOfWorkTestDbConnection();
        var uow = new UnitOfWork(connection);
        await uow.CommitAsync(TestContext.Current.CancellationToken);
        Assert.Equal(1, connection.Transaction.CommitAsyncCalls);
        Assert.Equal(0, connection.Transaction.CommitCalls);
        Assert.Equal(1, connection.Transaction.DisposeAsyncCalls);
        await uow.DisposeAsync();
        Assert.Equal(1, connection.Transaction.DisposeAsyncCalls);
        Assert.Equal(0, connection.Transaction.DisposeCalls);
    }

    [Fact]
    public async Task CommitAsync_FallsBackTo_Sync_Commit_For_NonDbTransaction()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        await uow.CommitAsync(TestContext.Current.CancellationToken);
        Assert.Equal(1, connection.Transaction.CommitCalls);
        Assert.Equal(1, connection.Transaction.DisposeCalls);
    }

    [Fact]
    public async Task CommitAsync_Raises_Error_If_Already_Committed()
    {
        using var connection = new UnitOfWorkTestDbConnection();
        var uow = new UnitOfWork(connection);
        await uow.CommitAsync(TestContext.Current.CancellationToken);
        await Assert.ThrowsAsync<InvalidOperationException>(
            () => uow.CommitAsync(TestContext.Current.CancellationToken));
        Assert.Equal(1, connection.Transaction.CommitAsyncCalls);
        Assert.Equal(1, connection.Transaction.DisposeAsyncCalls);
    }

    [Fact]
    public async Task CommitAsync_Calls_OnCommit_EvenIf_TransactionNotStarted_WhenDeferStartIsTrue()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection, deferStart: true);
        var commitCalls = 0;
        uow.OnCommit += () => commitCalls++;
        await uow.CommitAsync(TestContext.Current.CancellationToken);
        Assert.Null(connection.Transaction);
        Assert.Equal(1, commitCalls);
    }

    [Fact]
    public async Task CommitAsync_DoesNotCall_OnCommit_When_CommitAsync_Raises_An_Error()
    {
        using var connection = new UnitOfWorkTestDbConnection();
        var uow = new UnitOfWork(connection);
        int commitCalls = 0;
        uow.OnCommit += () => commitCalls++;
        connection.Transaction.ThrowOnCommitAsync = true;
        await Assert.ThrowsAsync<NotImplementedException>(
            () => uow.CommitAsync(TestContext.Current.CancellationToken));
        Assert.Equal(0, commitCalls);
    }

    [Fact]
    public async Task DisposeAsync_Uses_DbTransaction_DisposeAsync()
    {
        using var connection = new UnitOfWorkTestDbConnection();
        var uow = new UnitOfWork(connection);
        await uow.DisposeAsync();
        Assert.Equal(1, connection.Transaction.DisposeAsyncCalls);
        Assert.Equal(0, connection.Transaction.DisposeCalls);
    }

    [Fact]
    public async Task DisposeAsync_FallsBackTo_Sync_Dispose_For_NonDbTransaction()
    {
        using var connection = new UnitOfWorkTestConnection();
        var uow = new UnitOfWork(connection);
        await uow.DisposeAsync();
        Assert.Equal(1, connection.Transaction.DisposeCalls);
    }

    [Fact]
    public async Task DisposeAsync_Calls_Rollback_And_DoesNot_Dispose_Twice()
    {
        using var connection = new UnitOfWorkTestDbConnection();
        var uow = new UnitOfWork(connection);
        int rollbackCalls = 0;
        uow.OnRollback += () => rollbackCalls++;
        await uow.DisposeAsync();
        await uow.DisposeAsync();
        Assert.Equal(1, rollbackCalls);
        Assert.Equal(1, connection.Transaction.DisposeAsyncCalls);
    }

    [Fact]
    public async Task DisposeAsync_Calls_Rollback_Even_When_DisposeAsync_Raises_An_Error()
    {
        using var connection = new UnitOfWorkTestDbConnection();
        var uow = new UnitOfWork(connection);
        int rollbackCalls = 0;
        uow.OnRollback += () => rollbackCalls++;
        connection.Transaction.ThrowOnDisposeAsync = true;
        await Assert.ThrowsAsync<NotImplementedException>(async () => await uow.DisposeAsync());
        Assert.Equal(1, rollbackCalls);
    }

    [Fact]
    public async Task AwaitUsing_Disposes_Transaction_Asynchronously()
    {
        using var connection = new UnitOfWorkTestDbConnection();
        await using (var uow = new UnitOfWork(connection))
        {
        }

        Assert.Equal(1, connection.Transaction.DisposeAsyncCalls);
    }

    private class UnitOfWorkTestConnection : IDbConnection
    {
        public string ConnectionString { get => throw new NotImplementedException(); set => throw new NotImplementedException(); }
        public int ConnectionTimeout => throw new NotImplementedException();
        public string Database => throw new NotImplementedException();
        public ConnectionState State { get; set; } = ConnectionState.Closed;

        public IDbTransaction BeginTransaction()
        {
            if (State != ConnectionState.Open)
                throw new InvalidOperationException("BeginTransaction called for a closed connection!");

            if (Transaction != null)
                throw new InvalidOperationException("BeginTransaction called multiple times!");

            Transaction ??= new UnitOfWorkTestTransaction();
            return Transaction;
        }

        public IsolationLevel? BeginTransactionLevel { get; private set; }

        public IDbTransaction BeginTransaction(IsolationLevel il)
        {
            if (State != ConnectionState.Open)
                throw new InvalidOperationException("BeginTransaction called for a closed connection!");

            if (Transaction != null)
                throw new InvalidOperationException("BeginTransaction called multiple times!");

            BeginTransactionLevel = il;
            Transaction ??= new UnitOfWorkTestTransaction();
            return Transaction;
        }

        public UnitOfWorkTestTransaction Transaction { get; set; }

        public virtual void Open()
        {
            if (State == ConnectionState.Open)
                throw new InvalidOperationException("Open called for an open connection!");

            State = ConnectionState.Open;
            OpenCalls++;
        }

        public int OpenCalls { get; set; }

        public void ChangeDatabase(string databaseName) => throw new NotImplementedException();
        public void Close() => throw new NotImplementedException();
        public void Dispose() {}
        public IDbCommand CreateCommand() => throw new NotImplementedException();
        public void Commit() => throw new NotImplementedException();
    }

    private class UnitOfWorkTestConnectionWithStateChange : UnitOfWorkTestConnection, IHasConnectionStateChange
    {
        public StateChangeEventHandler stateChange;

        public event StateChangeEventHandler StateChange
        {
            add { stateChange += value; }
            remove { stateChange -= value; }
        }
    }

    private class UnitOfWorkTestTransaction : IDbTransaction, IDisposable
    {
        public IDbConnection Connection => throw new NotImplementedException();
        public IsolationLevel IsolationLevel => throw new NotImplementedException();

        public void Commit()
        {
            CommitCalls++;
            if (ThrowOnCommit)
                throw new NotImplementedException();
        }

        public int CommitCalls { get; set; }
        public bool ThrowOnCommit { get; set; }

        public void Dispose()
        {
            DisposeCalls++;
            if (ThrowOnDispose)
                throw new NotImplementedException();
        }

        public int DisposeCalls { get; set; }
        public bool ThrowOnDispose { get; set; }

        public int RollbackCalls { get; set; }

        public bool ThrowOnRollback { get; set; }

        public void Rollback()
        {
            RollbackCalls++;
            if (ThrowOnRollback) 
                throw new NotImplementedException();
        }
    }

    private class UnitOfWorkTestDbConnection : DbConnection
    {
        private ConnectionState state = ConnectionState.Closed;

        public override string ConnectionString { get; set; }
        public override string Database => throw new NotImplementedException();
        public override string DataSource => throw new NotImplementedException();
        public override string ServerVersion => throw new NotImplementedException();
        public override ConnectionState State => state;
        public override int ConnectionTimeout => throw new NotImplementedException();

        public UnitOfWorkTestDbTransaction Transaction { get; private set; }

        protected override DbTransaction BeginDbTransaction(IsolationLevel isolationLevel)
        {
            if (state != ConnectionState.Open)
                throw new InvalidOperationException("BeginTransaction called for a closed connection!");

            Transaction ??= new UnitOfWorkTestDbTransaction(this);
            return Transaction;
        }

        public override void ChangeDatabase(string databaseName) => throw new NotImplementedException();
        public override void Close() => state = ConnectionState.Closed;
        protected override DbCommand CreateDbCommand() => throw new NotImplementedException();
        public override void Open() => state = ConnectionState.Open;
    }

    private class UnitOfWorkTestDbTransaction(DbConnection connection) : DbTransaction
    {
        private readonly DbConnection connection = connection;

        protected override DbConnection DbConnection => connection;
        public override IsolationLevel IsolationLevel => IsolationLevel.Unspecified;

        public int CommitCalls { get; private set; }
        public int CommitAsyncCalls { get; private set; }
        public int DisposeCalls { get; private set; }
        public int DisposeAsyncCalls { get; private set; }
        public bool ThrowOnCommitAsync { get; set; }
        public bool ThrowOnDisposeAsync { get; set; }

        public override void Commit() => CommitCalls++;

        public override void Rollback()
        {
        }

        public override Task CommitAsync(CancellationToken cancellationToken = default)
        {
            CommitAsyncCalls++;
            if (ThrowOnCommitAsync)
                throw new NotImplementedException();

            return Task.CompletedTask;
        }

        public override ValueTask DisposeAsync()
        {
            DisposeAsyncCalls++;
            if (ThrowOnDisposeAsync)
                throw new NotImplementedException();

            return default;
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
                DisposeCalls++;

            base.Dispose(disposing);
        }
    }
}
