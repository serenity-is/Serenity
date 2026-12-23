using Microsoft.Extensions.Logging;
using System.Data.Common;

namespace Serenity.Data;

/// <summary>
/// The default connection factory.
/// </summary>
/// <remarks>
/// Creates a new instance.
/// </remarks>
/// <param name="connectionStrings">The named connection strings.</param>
/// <param name="profiler">The profiler, if any.</param>
/// <param name="loggerFactory">The optional logger factory (to be used by static SqlHelper methods).</param>
public class DefaultSqlConnections(IConnectionStrings connectionStrings, IConnectionProfiler? profiler = null, ILoggerFactory? loggerFactory = null)
    : ISqlConnections, IConnectionKeyFallbacks
{
    /// <summary>The connection strings.</summary>
    protected readonly IConnectionStrings connectionStrings = connectionStrings ?? throw new ArgumentNullException(nameof(connectionStrings));
    /// <summary>The connection key fallbacks, if the connection string source supports them.</summary>
    protected readonly IConnectionKeyFallbacks? connectionKeyFallbacks = connectionStrings as IConnectionKeyFallbacks;
    /// <summary>The profiler.</summary>
    protected readonly IConnectionProfiler? profiler = profiler;
    /// <summary>The logger factory.</summary>
    protected readonly ILoggerFactory? loggerFactory = loggerFactory;

    /// <summary>
    /// Lists all known connection strings.
    /// </summary>
    /// <returns>The list of all registered connections.</returns>
    public IEnumerable<IConnectionString> ListConnectionStrings()
    {
        return connectionStrings.ListConnectionStrings();
    }

    /// <summary>
    /// Creates an actual connection based on the provider name. This should not return a wrapped connection.
    /// </summary>
    /// <param name="connectionString">The connection string.</param>
    /// <param name="providerName">The provider name.</param>
    /// <param name="dialect">The dialect.</param>
    /// <returns>A new <see cref="IDbConnection"/> object.</returns>
    protected virtual IDbConnection CreateConnection(string connectionString, string providerName, ISqlDialect dialect)
    {
        ArgumentNullException.ThrowIfNull(providerName);
        ArgumentNullException.ThrowIfNull(connectionString);

        var factory = DbProviderFactories.GetFactory(providerName);
        var connection = factory.CreateConnection()!;
        try
        {
            connection.ConnectionString = connectionString;
        }
        catch
        {
            connection.Dispose();
            throw;
        }

        return connection;
    }

    /// <summary>
    /// Wraps and profiles the actual connection.
    /// </summary>
    /// <param name="connection">The actual connection.</param>
    /// <param name="providerName">The provider name.</param>
    /// <param name="dialect">The dialect.</param>
    /// <returns>The wrapped connection.</returns>
    protected virtual IDbConnection WrapConnection(IDbConnection connection, string providerName, ISqlDialect dialect)
    {
        if (profiler != null)
        {
            var profiled = profiler.Profile(connection);
            try
            {
                return new WrappedConnection(profiled, dialect, loggerFactory?.CreateLogger<ISqlConnections>());
            }
            catch
            {
                // Profile() may return a wrapper owning the raw connection;
                // don't orphan either if the outer wrap fails.
                if (!ReferenceEquals(profiled, connection))
                    (profiled as IDisposable)?.Dispose();
                throw;
            }
        }

        return new WrappedConnection(connection, dialect, loggerFactory?.CreateLogger<ISqlConnections>());
    }

    /// <summary>
    /// Creates a new <see cref="IDbConnection"/> for the given connection string, provider name, and dialect.
    /// </summary>
    /// <param name="connectionString">The connection string.</param>
    /// <param name="providerName">The provider name.</param>
    /// <param name="dialect">The dialect.</param>
    /// <returns>A new <see cref="IDbConnection"/> object.</returns>
    public virtual IDbConnection New(string connectionString, string providerName, ISqlDialect dialect)
    {
        var connection = CreateConnection(connectionString, providerName, dialect);
        try
        {
            return WrapConnection(connection, providerName, dialect);
        }
        catch
        {
            connection.Dispose();
            throw;
        }
    }

    /// <summary>
    /// Creates a new <see cref="IDbConnection"/> for the given connection key.
    /// </summary>
    /// <param name="connectionKey">The connection key.</param>
    /// <returns>A new <see cref="IDbConnection"/> object.</returns>
    public virtual IDbConnection NewByKey(string connectionKey)
    {
        var info = connectionStrings.TryGetConnectionString(connectionKey) ?? throw new InvalidOperationException(string.Format("No connection string with key {0} in configuration file!", connectionKey));
        var connection = New(info.ConnectionString, info.ProviderName, info.Dialect);
        if (info is ConnectionStringInfo { DetectServerVersion: true, ServerVersionDetected: false } detect)
            DetectServerVersionOnOpen(connection, detect);
        return connection;
    }

    /// <summary>
    /// Reads the version of the server when the connection is opened, for a connection key whose ServerVersion setting
    /// is "auto". It is read once for the key, as the provider gives it after opening without a query, and the connection
    /// and the later ones of the key get the dialect for that version. Queries that the connection made before it was
    /// opened use the dialect without a version.
    /// </summary>
    /// <param name="connection">The new connection.</param>
    /// <param name="info">The connection string of its key.</param>
    protected virtual void DetectServerVersionOnOpen(IDbConnection connection, ConnectionStringInfo info)
    {
        ArgumentNullException.ThrowIfNull(info);
        if (connection is not DbConnection dbConnection)
            return;

        void onStateChange(object sender, StateChangeEventArgs e)
        {
            if (e.CurrentState != ConnectionState.Open)
                return;

            dbConnection.StateChange -= onStateChange;
            if (!info.ServerVersionDetected)
            {
                Version? version = null;
                try
                {
                    version = ServerVersionParser.Parse(dbConnection.ServerVersion);
                }
                catch (Exception ex) when (ex is NotSupportedException or InvalidOperationException or NotImplementedException)
                {
                    // the provider doesn't tell it, which is not asked again
                }

                info.SetDetectedServerVersion(version);
            }

            // also when another connection has read it after this one was created
            if (connection is WrappedConnection wrapped && wrapped.Dialect.ServerVersion == null)
                wrapped.Dialect = info.Dialect;
        }

        dbConnection.StateChange += onStateChange;
    }

    /// <summary>
    /// Gets a connection string by its key.
    /// </summary>
    /// <param name="connectionKey">The connection key.</param>
    /// <returns>The connection string, or <c>null</c> if not found.</returns>
    public virtual IConnectionString? TryGetConnectionString(string connectionKey)
    {
        return connectionStrings.TryGetConnectionString(connectionKey);
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetConnectionKeyFallbacks(string connectionKey)
    {
        ArgumentException.ThrowIfNullOrEmpty(connectionKey);
        return connectionKeyFallbacks?.GetConnectionKeyFallbacks(connectionKey) ?? [connectionKey];
    }

    /// <inheritdoc/>
    public string? ResolveConnectionKey(string connectionKey)
    {
        ArgumentException.ThrowIfNullOrEmpty(connectionKey);
        return connectionKeyFallbacks?.ResolveConnectionKey(connectionKey) ??
               (connectionStrings.TryGetConnectionString(connectionKey) != null ? connectionKey : null);
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetConnectionKeysResolvingTo(string connectionKey)
    {
        ArgumentException.ThrowIfNullOrEmpty(connectionKey);
        return connectionKeyFallbacks?.GetConnectionKeysResolvingTo(connectionKey) ??
               (connectionStrings.TryGetConnectionString(connectionKey) != null ? [connectionKey] : []);
    }
}