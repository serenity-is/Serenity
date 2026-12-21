namespace Serenity.Data;

/// <summary>
/// Contains a connection string, its key, and provider name.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="ConnectionStringInfo"/> class.
/// </remarks>
/// <param name="connectionKey">The connection key.</param>
/// <param name="connectionString">The connection string.</param>
/// <param name="providerName">The name of the provider.</param>
/// <param name="dialect">The SQL dialect.</param>
public class ConnectionStringInfo(string connectionKey, string? connectionString, string? providerName, ISqlDialect dialect) : IConnectionString
{

    /// <summary>
    /// Gets the dialect.
    /// </summary>
    public ISqlDialect Dialect { get; private set; } = dialect ?? throw new ArgumentNullException(nameof(dialect));

    /// <summary>
    /// Gets the connection key.
    /// </summary>
    /// <value>
    /// The connection key.
    /// </value>
    public string ConnectionKey { get; private set; } = connectionKey ?? throw new ArgumentNullException(nameof(connectionKey));

    /// <summary>
    /// Gets the connection string.
    /// </summary>
    /// <value>
    /// The connection string.
    /// </value>
    public string ConnectionString { get; private set; } = connectionString ?? throw new ArgumentNullException(nameof(connectionString));

    /// <summary>
    /// Gets the name of the provider.
    /// </summary>
    /// <value>
    /// The name of the provider.
    /// </value>
    public string ProviderName { get; private set; } = providerName ?? throw new ArgumentNullException(nameof(providerName));

    /// <summary>
    /// Gets the default collation to use if the database for this connection
    /// is created by the application, or null to use the default of the server.
    /// </summary>
    public string? Collation { get; init; }

    /// <summary>
    /// Gets the comparer specification of this connection, if any.
    /// </summary>
    public string? Comparer { get; init; }

    /// <summary>
    /// Gets a value indicating whether a SQL Server database for this connection
    /// is created as a partially contained database, if it is created by the application.
    /// </summary>
    public bool PartialContainment { get; init; }

    private int serverVersionDetected;

    /// <summary>
    /// Gets a value indicating whether the version of the server is read from the server when a connection is opened
    /// for the first time, as the ServerVersion setting of the connection is "auto".
    /// </summary>
    public bool DetectServerVersion { get; init; }

    /// <summary>
    /// Gets a value indicating whether the version of the server was read already, or tried, so it is not read again.
    /// </summary>
    public bool ServerVersionDetected => Volatile.Read(ref serverVersionDetected) != 0;

    /// <summary>
    /// Sets the version that was read from the server, once: the <see cref="Dialect"/> becomes a copy for that version.
    /// The later calls do nothing.
    /// </summary>
    /// <param name="version">The version, or null when the server didn't tell it, which is not asked again.</param>
    /// <returns>True for the first call.</returns>
    public bool SetDetectedServerVersion(Version? version)
    {
        if (Interlocked.Exchange(ref serverVersionDetected, 1) != 0)
            return false;

        if (version != null)
            Dialect = Dialect.WithServerVersion(version);
        return true;
    }
}