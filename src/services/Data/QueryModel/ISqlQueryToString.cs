
namespace Serenity.Data;

/// <summary>
/// Interface for types that can convert an <see cref="ISqlQuery"/> to its string representation.
/// </summary>
/// <remarks>
/// Implementations are responsible for validating that the query is renderable,
/// including rejecting queries without selected columns when their SQL format requires them.
/// </remarks>
public interface ISqlQueryToString
{
    /// <summary>
    /// Converts the query to string.
    /// </summary>
    /// <param name="sqlQuery">The SQL query to convert.</param>
    /// <param name="countQuery">The query that returns the number of records, if
    /// <see cref="ISqlQuery.CountRecords"/> is true, otherwise null. It is a query of its own, so don't add
    /// it to the returned text, also when the dialect has <see cref="ISqlDialect.MultipleResultsets"/>.</param>
    /// <returns>The string representation of the query, without the count query.</returns>
    string ToString(ISqlQuery sqlQuery, out string? countQuery);
}
