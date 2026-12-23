using System.Data.Common;

namespace Serenity.Data;

/// <summary>
/// Unit of work implementation.
/// </summary>
/// <seealso cref="IDisposable" />
/// <seealso cref="IAsyncDisposable" />
/// <seealso cref="IUnitOfWork" />
public class UnitOfWork : IDisposable, IAsyncDisposable, IUnitOfWork
{
    private readonly IDbConnection connection;
    private IDbTransaction? transaction;
    private Action? onCommit;
    private Action? onRollback;
    private readonly IsolationLevel isolationLevel;
    private bool initialized;
    private bool commited;
    private bool disposed;
    private bool transactionStarted;
    private Exception? initializationError;

    /// <summary>
    /// Initializes a new instance of the <see cref="UnitOfWork"/> class.
    /// </summary>
    /// <param name="connection">The connection.</param>
    /// <exception cref="ArgumentNullException">connection</exception>
    public UnitOfWork(IDbConnection connection)
        : this(connection, IsolationLevel.Unspecified, deferStart: false)
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="UnitOfWork"/> class.
    /// </summary>
    /// <param name="connection">The connection.</param>
    /// <exception cref="ArgumentNullException">connection</exception>
    /// <param name="deferStart">Defers starting of the transaction until the connection is opened 
    /// if it has a statechange event, or the first moment connection property is read. 
    /// If the connection is already open this flag has no effect.
    /// If the passed connection does not have a statechange event and is accessed somewhere else 
    /// (e.g. other than via the UnitOfWork.Connection property),  it may cause consistency 
    /// issues so ensure it is not accessed via other means.</param>
    /// <exception cref="ArgumentNullException">connection</exception>
    public UnitOfWork(IDbConnection connection, bool deferStart)
        : this(connection, IsolationLevel.Unspecified, deferStart)
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="UnitOfWork"/> class
    /// with the specified System.Data.IsolationLevel value.
    /// </summary>
    /// <param name="connection">The connection.</param>
    /// <param name="il">One of the <see cref="T:System.Data.IsolationLevel"></see> values.</param>
    /// <param name="deferStart">Defers starting of the transaction until the connection is opened 
    /// if it has a statechange event, or the first moment connection property is read. 
    /// If the connection is already open this flag has no effect.
    /// If the passed connection does not have a statechange event and is accessed somewhere else 
    /// (e.g. other than via the UnitOfWork.Connection property),  it may cause consistency 
    /// issues so ensure it is not accessed via other means.</param>
    /// <exception cref="ArgumentNullException">connection</exception>
    public UnitOfWork(IDbConnection connection, IsolationLevel il, bool deferStart = false)
    {
        this.connection = connection ?? throw new ArgumentNullException(nameof(connection));
        isolationLevel = il;
        if (!deferStart || connection.State == ConnectionState.Open)
            Initialize();
        else
        {
            if (connection is IHasConnectionStateChange hasStateChange)
                hasStateChange.StateChange += StateChangeHandler;
            else if (connection is DbConnection dbConnection)
                dbConnection.StateChange += StateChangeHandler;
        }
    }

    private void UnbindStateChange()
    {
        if (connection is IHasConnectionStateChange hasStateChange)
            hasStateChange.StateChange -= StateChangeHandler;
        else if (connection is DbConnection dbConnection)
            dbConnection.StateChange -= StateChangeHandler;
    }

    private void StateChangeHandler(object sender, StateChangeEventArgs e)
    {
        if (e.CurrentState == ConnectionState.Open &&
            e.OriginalState != ConnectionState.Open)
        {
            Initialize();
        }
    }

    private void Initialize()
    {
        if (initialized || disposed)
            return;

        initialized = true;
        UnbindStateChange();

        try
        {
            connection.EnsureOpen();
            transaction = isolationLevel == IsolationLevel.Unspecified ? connection.BeginTransaction()
                : connection.BeginTransaction(isolationLevel);
            transactionStarted = true;
        }
        catch (Exception ex)
        {
            initializationError = ex;
            throw;
        }
    }

    private void ThrowIfInitializationFailed()
    {
        if (initializationError is not null)
            throw new InvalidOperationException("UnitOfWork initialization failed. See inner exception for details.",
                initializationError);
    }

    /// <summary>
    /// Gets the connection.
    /// </summary>
    /// <value>
    /// The connection.
    /// </value>
    public IDbConnection Connection
    {
        get
        {
            if (connection is not IHasConnectionStateChange &&
                connection is not DbConnection)
                Initialize();

            ThrowIfInitializationFailed();
            return connection;
        }
    }

    /// <summary>
    /// Rollbacks the transaction if any and calls onRollback event.
    /// </summary>
    public void Dispose()
    {
        if (disposed)
            return;

        UnbindStateChange();

        onCommit = null;
        try
        {
            try
            {
                transaction?.Dispose();
            }
            finally
            { 
                onRollback?.Invoke();
            }
        }
        finally
        {
            transaction = null;
            onRollback = null;
            disposed = true;
        }
    }

    /// <summary>
    /// Rollbacks the transaction if any and calls onRollback event asynchronously.
    /// </summary>
    public async ValueTask DisposeAsync()
    {
        if (disposed)
            return;

        UnbindStateChange();

        onCommit = null;
        try
        {
            try
            {
                if (transaction is IAsyncDisposable asyncDisposable)
                    await asyncDisposable.DisposeAsync().ConfigureAwait(false);
                else
                    transaction?.Dispose();
            }
            finally
            {
                onRollback?.Invoke();
            }
        }
        finally
        {
            transaction = null;
            onRollback = null;
            disposed = true;
        }
    }

    /// <summary>
    /// Commits this transaction.
    /// </summary>
    /// <remarks>
    /// When no underlying transaction exists (e.g. deferStart with a connection
    /// that was never opened) there is nothing to commit, but <see cref="OnCommit"/>
    /// still fires as Commit completed without error. Check
    /// <see cref="HasStartedTransaction"/> when it matters whether work actually ran
    /// transactionally.
    /// </remarks>
    /// <exception cref="InvalidOperationException">Transaction is already committed!</exception>
    /// <exception cref="ObjectDisposedException">The unit of work is disposed.</exception>
    public void Commit()
    {
        if (commited)
            throw new InvalidOperationException("Transaction is already committed!");

        ObjectDisposedException.ThrowIf(disposed, this);
        ThrowIfInitializationFailed();

        Exception? error = null;
        try
        {
            transaction?.Commit();
        }
        catch (Exception ex) when (transaction is WrappedTransaction { IsCommitted: true })
        {
            // a handler of the transaction failed, but the changes are saved
            error = ex;
        }

        AfterCommit(error);
    }

    /// <summary>
    /// Commits this transaction asynchronously.
    /// </summary>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <exception cref="InvalidOperationException">Transaction is already committed!</exception>
    /// <exception cref="ObjectDisposedException">The unit of work is disposed.</exception>
    public async Task CommitAsync(CancellationToken cancellationToken = default)
    {
        if (commited)
            throw new InvalidOperationException("Transaction is already committed!");

        ObjectDisposedException.ThrowIf(disposed, this);
        ThrowIfInitializationFailed();

        Exception? error = null;
        try
        {
            if (transaction is DbTransaction dbTransaction)
                await dbTransaction.CommitAsync(cancellationToken).ConfigureAwait(false);
            else
                transaction?.Commit();
        }
        catch (Exception ex) when (transaction is WrappedTransaction { IsCommitted: true })
        {
            // a handler of the transaction failed, but the changes are saved
            error = ex;
        }

        await AfterCommitAsync(error).ConfigureAwait(false);
    }

    private void AfterCommit(Exception? error)
    {
        commited = true;

        onRollback = null;
        var completedTransaction = transaction;
        transaction = null;
        try
        {
            completedTransaction?.Dispose();
        }
        catch (Exception ex)
        {
            error ??= ex;
        }

        var handlers = onCommit;
        onCommit = null;
        CommitHandlers.InvokeAll(handlers, error);
    }

    private async Task AfterCommitAsync(Exception? error)
    {
        commited = true;

        onRollback = null;
        var completedTransaction = transaction;
        transaction = null;
        try
        {
            if (completedTransaction is IAsyncDisposable asyncDisposable)
                await asyncDisposable.DisposeAsync().ConfigureAwait(false);
            else
                completedTransaction?.Dispose();
        }
        catch (Exception ex)
        {
            error ??= ex;
        }

        var handlers = onCommit;
        onCommit = null;
        CommitHandlers.InvokeAll(handlers, error);
    }

    /// <summary>
    /// Returns true if the transaction is tried to be started at least once.
    /// This always returns true if deferStart is not true.
    /// </summary>
    public bool Initialized => initialized;

    /// <summary>
    /// Gets whether the unit of work's transaction was actually started.
    /// Unlike <see cref="Initialized"/>, which is also true when the start was
    /// attempted but failed, this is only set after BeginTransaction succeeds.
    /// Once true it stays true, including after commit, rollback and dispose.
    /// </summary>
    public bool HasStartedTransaction => transactionStarted;

    /// <summary>
    /// Gets whether the unit of work is already committed or disposed.
    /// </summary>
    public bool IsCompleted => commited || disposed;

    /// <summary>
    /// Occurs when Commit completes without error. This signals operation
    /// success, not necessarily a database transaction commit: when no
    /// underlying transaction exists the event still fires. All the handlers are
    /// called, even if one of them throws; the first exception is thrown after.
    /// </summary>
    public event Action OnCommit
    {
        add { onCommit += value; }
        remove { onCommit -= value; }
    }

    /// <summary>
    /// Occurs when the unit of work is disposed without a prior Commit.
    /// This is tied to the operation outcome, not to a database transaction:
    /// it also fires when no underlying transaction was ever started.
    /// </summary>
    public event Action OnRollback
    {
        add { onRollback += value; }
        remove { onRollback -= value; }
    }
}
