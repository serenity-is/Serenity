namespace Serenity.Data;

/// <summary>
/// A connection string setting.
/// </summary>
public class ConnectionStringEntry
{
    /// <summary>
    /// Gets or sets the connection string.
    /// </summary>
    public string? ConnectionString { get; set; }
    /// <summary>
    /// Gets or sets the provider name.
    /// </summary>
    public string? ProviderName { get; set; }
    /// <summary>
    /// Gets or sets the dialect name.
    /// </summary>
    public string? Dialect { get; set; }

    /// <summary>
    /// Gets or sets the version of the database server, e.g. "8.0" for MySQL 8, which some capabilities of the dialect
    /// depend on, e.g. <see cref="ISqlDialect.CanUseRowNumber"/>, or "auto" to read it from the server when a connection
    /// is opened for the first time, once for the connection key. Default is null, an unknown version.
    /// </summary>
    public string? ServerVersion { get; set; }

    /// <summary>
    /// Gets or sets the dialect instance.
    /// </summary>
    public ISqlDialect? DialectInstance { get; set; }

    /// <summary>
    /// Gets or sets the comparer specification used to compare string field values for
    /// this connection, e.g. "Ordinal", "OrdinalIgnoreCase", "CurrentCultureIgnoreCase",
    /// "tr-TR" or "tr-TR:IgnoreCase". Defaults to null, meaning
    /// <see cref="SqlSettings.DefaultComparer"/> is used.
    /// </summary>
    public string? Comparer { get; set; }

    /// <summary>
    /// Gets or sets the default collation to use if the database for this connection is created
    /// by the application, in the format of the database engine, e.g. "Turkish_100_CI_AS" for
    /// SQL Server. It has no effect on a database that already exists. Defaults to null,
    /// meaning the database is created with the default collation of the server.
    /// </summary>
    /// <remarks>
    /// It can also be one of the <see cref="SqlCollationMapper"/> keywords, to map <see cref="Comparer"/>
    /// to a collation of the database engine. "automap" throws and "tryautomap" uses no collation if there
    /// is no match. Their "automaptolerant" and "tryautomaptolerant" versions also accept
    /// a collation that only differs in case or accent sensitivity.
    /// </remarks>
    public string? Collation { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether a SQL Server database for this connection is created as a
    /// partially contained database, if it is created by the application. Table and column names of such
    /// a database are compared by a fixed case insensitive collation, whatever <see cref="Collation"/> is.
    /// </summary>
    /// <remarks>
    /// The "contained database authentication" setting of the server must already be enabled, and
    /// such a database can't use replication, change data capture or change tracking.
    /// </remarks>
    public bool PartialContainment { get; set; }

    /// <summary>
    /// Gets or sets a semicolon-separated list of connection keys that fall back to this
    /// connection when they are not configured. For example, "ProFeatures;ProWorkLog".
    /// </summary>
    /// <remarks>
    /// This is equivalent to declaring <c>[assembly: ConnectionKeyFallback(key, thisConnectionKey)]</c>
    /// for each listed key, but is driven by configuration and overrides any such assembly attribute.
    /// </remarks>
    public string? FallbackFor { get; set; }

    private HashSet<string>? fallbackForKeys;

    /// <summary>
    /// Gets the parsed, trimmed connection keys from <see cref="FallbackFor"/>, split on ';'.
    /// Returns an empty set when <see cref="FallbackFor"/> is null or empty. Parsed lazily and cached.
    /// </summary>
    [JsonIgnore]
    public IReadOnlyCollection<string> FallbackForKeys
        => fallbackForKeys ??= FallbackFor is null
            ? []
            : new HashSet<string>(
                FallbackFor.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
                StringComparer.OrdinalIgnoreCase);
}