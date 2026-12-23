namespace Serenity.Data;

/// <summary>
/// The names that the columns of a query have for an outer query.
/// </summary>
internal sealed class SqlQueryOutputColumns
{
    private readonly IReadOnlyList<SqlQuery.Column> columns;
    private readonly string[] names;
    private readonly bool[] generated;

    private SqlQueryOutputColumns(IReadOnlyList<SqlQuery.Column> columns)
    {
        this.columns = columns;
        names = new string[columns.Count];
        generated = new bool[columns.Count];
    }

    /// <summary>
    /// Creates the list, or returns null when it is not known which columns the query has, e.g. for <c>T0.*</c>.
    /// </summary>
    public static SqlQueryOutputColumns? TryCreate(IReadOnlyList<SqlQuery.Column> columns, ISqlDialect dialect)
    {
        var result = new SqlQueryOutputColumns(columns);
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < columns.Count; i++)
        {
            var column = columns[i];
            if (string.IsNullOrEmpty(column.ColumnName) && column.Expression.TrimEnd().EndsWith('*'))
                return null;

            var name = string.IsNullOrEmpty(column.ColumnName) ? GetFieldName(column.Expression, dialect) :
                dialect.QuoteColumnAlias(column.ColumnName);

            if (name is null || (!used.Add(SqlSyntax.Unquote(name)) && string.IsNullOrEmpty(column.ColumnName)))
            {
                name = "x__c" + i.ToInvariant() + "__";
                result.generated[i] = true;
            }

            result.names[i] = name;
        }

        return result;
    }

    /// <summary>
    /// Gets the name that has to be added to a column, as it has none that an outer query could use.
    /// </summary>
    public string? GetGeneratedName(int index) => generated[index] ? names[index] : null;

    /// <summary>
    /// Gets the list of the names for the outer query.
    /// </summary>
    public string SelectList => string.Join(", ", names);

    /// <summary>
    /// Writes the order of the query with the names of its columns, or returns null when it has something
    /// that isn't one of the columns.
    /// </summary>
    public string? GetOrderBy(IEnumerable<string> orderBy, string alias)
    {
        var result = new List<string>();
        foreach (var item in orderBy)
        {
            var expression = item.Trim();
            var desc = expression.EndsWith(SqlKeywords.Desc, StringComparison.OrdinalIgnoreCase);
            if (desc)
                expression = expression[..^SqlKeywords.Desc.Length].TrimEnd();

            var index = Find(expression);
            if (index < 0)
                return null;

            result.Add(alias + "." + names[index] + (desc ? SqlKeywords.Desc : ""));
        }

        return result.Count == 0 ? null : string.Join(", ", result);
    }

    private int Find(string expression)
    {
        for (var i = 0; i < columns.Count; i++)
            if (!string.IsNullOrEmpty(columns[i].ColumnName) &&
                SqlSyntax.AreSameIdentifier(columns[i].ColumnName!, expression))
                return i;

        for (var i = 0; i < columns.Count; i++)
            if (string.Equals(columns[i].Expression, expression, StringComparison.OrdinalIgnoreCase))
                return i;

        return -1;
    }

    /// <summary>
    /// Gets the name of the field when an expression has nothing else, e.g. <c>[Id]</c> for <c>T0.[Id]</c>.
    /// </summary>
    private static string? GetFieldName(string expression, ISqlDialect dialect)
    {
        expression = expression.Trim();
        var start = expression.EndsWith(']') ? expression.LastIndexOf('[') :
            expression.LastIndexOf('.') + 1;
        if (start < 0)
            return null;

        var name = expression[start..];
        if (!SqlSyntax.IsValidQuotedIdentifier(name))
            return null;

        if (start == 0)
            return SqlSyntax.IsQuoted(name) || !dialect.IsReservedKeyword(name) ? name : null;

        var alias = expression[..(start - 1)];
        return expression[start - 1] == '.' && SqlSyntax.IsValidQuotedIdentifier(alias) ? name : null;
    }
}
