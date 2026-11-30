namespace Serenity.Data;

/// <summary>
/// The tables that hold sensitive or internal data, which the features that browse or query the tables of a database,
/// like the Data Explorer and the SQL datasets, leave out by default. Each module declares its own, with
/// <see cref="SensitiveTableAttribute"/> on its rows and <see cref="SensitiveTablesAttribute"/> on its assembly.
/// </summary>
public interface ISensitiveTableRegistry
{
    /// <summary>
    /// Gets the names and the patterns of the sensitive tables.
    /// </summary>
    IReadOnlyList<SensitiveTablePattern> Patterns { get; }

    /// <summary>
    /// Gets whether a table is sensitive.
    /// </summary>
    /// <param name="schema">The schema of the table, or null when the database has none.</param>
    /// <param name="table">The name of the table.</param>
    bool IsSensitive(string? schema, string table);
}
