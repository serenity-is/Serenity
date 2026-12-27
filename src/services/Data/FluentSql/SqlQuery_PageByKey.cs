using System.Text.RegularExpressions;

namespace Serenity.Data;

public partial class SqlQuery
{
    // more keys than this are not looked up one by one, so there is nothing to gain
    private const int PageByKeyMaxTake = 1000;

    private string? pageByKey;
    private bool hasOtherSources;

    /// <summary>
    /// Sets the expression of a unique key, so that a page of the query may be read in two steps in the same statement:
    /// the keys of the page first, and the columns of only the records with these keys after. Otherwise some databases
    /// read the joined tables also for all the records that are skipped or sorted.
    /// </summary>
    /// <remarks>
    /// The result is the same. The query is written as usual when it can't be split, e.g. when it has no
    /// <see cref="Take(int)"/>, it is distinct, grouped or a union, it has a join or a table that is not declared by the row it is
    /// from, or a window function, and in the databases where it isn't known to be faster.
    /// It is not copied by <see cref="Clone"/>.
    /// </remarks>
    /// <param name="keyExpression">The expression, e.g. <c>T0.[OrderID]</c>, which must have a different value in
    /// each record of the query, or null to turn it off.</param>
    /// <returns>The query itself.</returns>
    public SqlQuery PageByKey(string? keyExpression)
    {
        BeforeModify();
        pageByKey = keyExpression.TrimToNull();
        return this;
    }

    [GeneratedRegex(@"\bOVER\s*\(", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex WindowFunctionRegex();

    private static string WithoutDirection(string orderBy)
    {
        orderBy = orderBy.Trim();
        return orderBy.EndsWith(SqlKeywords.Desc, StringComparison.OrdinalIgnoreCase) ?
            orderBy[..^SqlKeywords.Desc.Length].TrimEnd() : orderBy;
    }

    private bool CanPageByKey(ISqlDialect dialect)
    {
        if (pageByKey is null || take <= 0 || take > PageByKeyMaxTake || orderBy is not { Count: > 0 } ||
            distinct || hasOtherSources || groupBy is { Length: > 0 } || having is { Length: > 0 } ||
            unionQuery is not null || parent is not null || !string.IsNullOrEmpty(forXml) || !string.IsNullOrEmpty(forJson))
            return false;

        var isMySql = dialect.ServerType == nameof(ServerType.MySql);
        if (!isMySql && dialect.ServerType is not (nameof(ServerType.SqlServer) or nameof(ServerType.Postgres) or nameof(ServerType.Sqlite)))
            return false;

        // the number of the row would be another column of the keys
        if (skip > 0 && !dialect.CanUseOffsetFetch)
            return false;

        // nothing else is read for the columns
        if (!from.ToString().Contains(" JOIN ", StringComparison.OrdinalIgnoreCase))
            return false;

        // the index of the key gives the first records without sorting. MySQL may still join and sort all of them
        if (!isMySql && skip == 0 && string.Equals(WithoutDirection(orderBy[0]), pageByKey, StringComparison.OrdinalIgnoreCase))
            return false;

        foreach (var item in orderBy)
        {
            // the alias or the number of a column, which the query of the keys doesn't have
            if (WithoutDirection(item).AsSpan().IndexOfAny('.', '(') < 0 || WindowFunctionRegex().IsMatch(item))
                return false;
        }

        // the value would be calculated from the records of the page only
        return !columns.Any(x => WindowFunctionRegex().IsMatch(x.Expression));
    }

    private string? TryFormatPageByKey(ISqlDialect dialect, out string? countQuery)
    {
        countQuery = null;

        if (!CanPageByKey(dialect))
            return null;

        if (countRecords)
            Format(this, dialect, out countQuery);

        // all of the joins are kept, as an inner join is also a filter
        var keys = Clone();
        keys.countRecords = false;
        keys.columns = [new Column(pageByKey!, null, -1, null)];
        var keysText = Format(keys, dialect, out _);

        // MySQL doesn't accept a limit directly in an IN subquery
        if (dialect.ServerType == nameof(ServerType.MySql))
            keysText = "SELECT * FROM (" + keysText + ") x__keys__";

        var page = Clone();
        page.countRecords = false;
        page.skip = 0;
        page.take = 0;
        page.whereCriteria = [Criteria.Empty];
        page.whereClause = new StringBuilder(pageByKey).Append(" IN (").Append(keysText).Append(')');
        return Format(page, dialect, out _);
    }
}
