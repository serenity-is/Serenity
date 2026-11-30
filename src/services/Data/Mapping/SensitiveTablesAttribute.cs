namespace Serenity.Data;

/// <summary>
/// Declares tables of an assembly that hold sensitive or internal data, by their names or patterns, e.g. the tables of a
/// module with a prefix: <c>[assembly: SensitiveTables("acc_*", "aud_*")]</c>. A pattern may have the wildcards * and ?,
/// and a schema, e.g. "sales.Payments"; without one, it is a table in the default schema (dbo, public) or in a database
/// without schemas. See <see cref="ISensitiveTableRegistry"/>, and <see cref="SensitiveTableAttribute"/> for the table of
/// a row.
/// </summary>
/// <param name="patterns">The names or the patterns of the tables.</param>
[AttributeUsage(AttributeTargets.Assembly, AllowMultiple = true)]
public class SensitiveTablesAttribute(params string[] patterns) : Attribute
{
    /// <summary>
    /// Gets the names or the patterns of the tables.
    /// </summary>
    public IReadOnlyList<string> Patterns { get; } = patterns ?? [];
}
