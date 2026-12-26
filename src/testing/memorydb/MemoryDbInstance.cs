using Microsoft.Data.Sqlite;
using System.Diagnostics;

namespace Serenity.Testing;

public class MemoryDbInstance : IDisposable
{
    private readonly string connectionString;
    private readonly WrappedConnection connection;
    private bool disposed;
    private readonly ISqlDialect localDialect;
    private readonly HashSet<string> schemas;
    private readonly string memDatabaseId;
    // private in-memory copies of the main database and of the attached schemas, by schema
    private readonly Dictionary<string, SqliteConnection> snapshots = new(StringComparer.OrdinalIgnoreCase);
    private const string MainSchema = "main";

    public MemoryDbInstance(string prefix = "")
    {
        memDatabaseId = prefix + Guid.NewGuid().ToString("N");

        connectionString = "Data Source=" +
            memDatabaseId +
            ";Mode=Memory;Cache=Shared";

        localDialect = SqlSettings.SetLocalDialect(SqliteDialect.Instance);
        connection = new WrappedConnection(new SqliteConnection(connectionString),
            SqliteDialect.Instance);
        connection.Open();
        schemas = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Gets or sets how long <see cref="RestoreSnapshot"/> and <see cref="Reset"/> wait for the other connections to
    /// end their transactions and close their readers, before they give up with an error. The default is 5 seconds.
    /// </summary>
    public TimeSpan RestoreTimeout { get; set; } = TimeSpan.FromSeconds(5);

    /// <summary>Remembers the current tables and data of the database, including the attached schemas.</summary>
    public void CreateSnapshot()
    {
        var source = (SqliteConnection)connection.ActualConnection;
        try
        {
            foreach (var schema in schemas.Prepend(MainSchema))
            {
                if (!snapshots.TryGetValue(schema, out var snapshot))
                {
                    snapshots[schema] = snapshot = new SqliteConnection("Data Source=:memory:;Pooling=False");
                    snapshot.Open();
                }

                source.BackupDatabase(snapshot, MainSchema, schema);
            }
        }
        catch
        {
            DisposeSnapshots();
            throw;
        }
    }

    /// <summary>
    /// Sets the tables and the data back to the ones of the last <see cref="CreateSnapshot"/>, including the attached
    /// schemas. A schema that was attached after the snapshot is emptied. Does nothing if there is no snapshot.
    /// </summary>
    /// <exception cref="InvalidOperationException">Another connection still uses the database after
    /// <see cref="RestoreTimeout"/>.</exception>
    public void RestoreSnapshot()
    {
        if (snapshots.Count > 0)
            RestoreFrom(snapshots);
    }

    /// <summary>
    /// Sets the database back to its snapshot, or drops all its tables if there is no snapshot. The connections that are
    /// made with the same connection string, e.g. the ones of a running application, see the result.
    /// </summary>
    /// <exception cref="InvalidOperationException">Another connection still uses the database after
    /// <see cref="RestoreTimeout"/>.</exception>
    public void Reset()
    {
        RestoreFrom(snapshots);
    }

    private void RestoreFrom(Dictionary<string, SqliteConnection> sources)
    {
        var target = (SqliteConnection)connection.ActualConnection;
        SqliteConnection.ClearAllPools();

        using var empty = new SqliteConnection("Data Source=:memory:;Pooling=False");
        empty.Open();

        var watch = Stopwatch.StartNew();
        foreach (var schema in schemas.Prepend(MainSchema).ToArray())
        {
            var source = sources.TryGetValue(schema, out var snapshot) ? snapshot : empty;
            while (true)
            {
                try
                {
                    source.BackupDatabase(target, schema, MainSchema);
                    break;
                }
                catch (SqliteException ex)
                {
                    if (watch.Elapsed >= RestoreTimeout)
                        throw new InvalidOperationException($"The {schema} schema of the test database {memDatabaseId} couldn't " +
                            $"be restored in {RestoreTimeout.TotalSeconds:0.#} seconds. A connection of the test, or of the " +
                            "application, e.g. for a request that is still running, has an open transaction or reader on it.", ex);

                    Thread.Sleep(10);
                }
            }
        }
    }

    private void DisposeSnapshots()
    {
        foreach (var snapshot in snapshots.Values)
            snapshot.Dispose();
        snapshots.Clear();
    }

    protected virtual void Dispose(bool disposing)
    {
        if (!disposed)
        {
            if (disposing)
            {
                SqlSettings.SetLocalDialect(localDialect);
                DisposeSnapshots();
                connection?.Dispose();
            }

            disposed = true;
        }
    }

    public void EnsureSchema(string schema)
    {
        if (schemas.Contains(schema))
            return;

        AttachSchema(Connection, schema);

        schemas.Add(schema);
    }

    private void AttachSchema(IDbConnection connection, string schema)
    {
        SqlHelper.ExecuteNonQuery(connection, "ATTACH DATABASE 'file:" +
            memDatabaseId + "_" + schema + "?mode=memory&cache=shared' AS " + schema);
    }

    public IReadOnlySet<string> Schemas => schemas;
    public IDbConnection Connection => connection;
    public ISet<string> FallbackFor { get; } = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

    public void Dispose()
    {
        Dispose(disposing: true);
        GC.SuppressFinalize(this);
    }

    public void CreateFunction<T1, TResult>(string name, Func<T1, TResult> function,
        bool isDeterministic = false)
    {
        var connection = ((SqliteConnection)((IHasActualConnection)Connection).ActualConnection);
        connection.CreateFunction(name, function, isDeterministic);
        OnConnectionOpen += (cnn) =>
        {
            cnn.CreateFunction(name, function, isDeterministic);
        };
    }

    public Action<SqliteConnection> OnConnectionOpen;

    internal string ConnectionString => connectionString;

    internal IDbConnection AttachSchemasOnOpen(IDbConnection connection)
    {
        var dbConnection = connection as SqliteConnection ??
            (connection as IHasActualConnection)?.ActualConnection as SqliteConnection;
        dbConnection?.StateChange += (s, e) =>
            {
                if (e.OriginalState != ConnectionState.Open &&
                    e.CurrentState == ConnectionState.Open)
                {
                    foreach (var schema in schemas)
                        AttachSchema(dbConnection, schema);

                    OnConnectionOpen?.Invoke(dbConnection);
                }
            };

        return connection;
    }
}