namespace Serenity.Data;

/// <summary>
/// Marks the table of a row as one that holds sensitive or internal data, e.g. the users, the sessions or a log, so that
/// the features that browse or query the tables of a database, like the Data Explorer and the SQL datasets, leave it out
/// by default. See <see cref="ISensitiveTableRegistry"/>, and <see cref="SensitiveTablesAttribute"/> for tables without
/// a row.
/// </summary>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class SensitiveTableAttribute : Attribute
{
}
