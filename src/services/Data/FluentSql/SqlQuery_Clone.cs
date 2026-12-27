namespace Serenity.Data;

public partial class SqlQuery
{
    /// <summary>
    /// Creates a clone of the query.
    /// </summary>
    /// <returns>A cloned query.</returns>
    /// <remarks>
    /// Clones states like TrackAssignments, AssignedFields etc,
    /// creates a copy of Params dictionary. The key of <see cref="PageByKey"/> is not copied,
    /// as a clone is usually for something else, e.g. a total.
    /// </remarks>
    public SqlQuery Clone()
    {
        var clone = new SqlQuery
        {
            skip = skip,
            take = take,
            countRecords = countRecords,
            distinct = distinct,
            omitParens = omitParens,
            into = [.. into],
            fromSources = [.. fromSources],
            whereCriteria = [.. whereCriteria],
            whereClause = new StringBuilder(whereClause.ToString()),
            intoIndex = intoIndex,
            forXml = forXml,
            forJson = forJson,
            unionType = unionType,
            hasOtherSources = hasOtherSources
        };

        if (unionQuery != null)
        {
            clone.unionQuery = unionQuery.Clone();
            clone.unionQuery.parent = clone;
        }

        Column s;
        for (int i = 0; i < columns.Count; i++)
        {
            s = columns[i];
            var si = new Column(s.Expression, s.ColumnName, s.IntoRowIndex, s.IntoField);
            clone.columns.Add(si);
        }

        clone.from = new StringBuilder(from.ToString());
        if (orderBy != null)
        {
            clone.orderBy = [];
            clone.orderBy.AddRange(orderBy);
        }

        if (groupBy != null)
            clone.groupBy = new StringBuilder(groupBy.ToString());

        if (having != null)
            clone.having = new StringBuilder(having.ToString());

        CloneParams(clone);

        CloneAliasExpressionsTo(clone);

        if (aliasWithJoins != null)
            clone.aliasWithJoins = new Dictionary<string, IHaveJoins>(
                aliasWithJoins, StringComparer.OrdinalIgnoreCase);

        return clone;
    }
}
