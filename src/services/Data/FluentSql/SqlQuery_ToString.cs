namespace Serenity.Data;

public partial class SqlQuery
{
    /// <summary>
    ///   Formats SQL Query as string. If paging is used and skip requested, multiple queries 
    ///   might be created one after each other.</summary>
    /// <returns>
    ///   Formatted SELECT statement.</returns>
    public override string ToString()
    {
        return GetCachedToString(currentDialect => ToString(this, currentDialect));
    }

    IReadOnlyList<Column> ISqlQuery.Columns => columns.AsReadOnly();
    bool ISqlQuery.Distinct => distinct;
    string? ISqlQuery.ForJson => forJson;
    string? ISqlQuery.ForXml => forXml;
    string? ISqlQuery.From => from?.ToString();
    string? ISqlQuery.GroupBy => groupBy?.ToString();
    string? ISqlQuery.Having => having?.ToString();
    bool ISqlQuery.OmitParens => omitParens;
    IReadOnlyList<string> ISqlQuery.OrderBy => orderBy?.AsReadOnly() ?? (IReadOnlyList<string>)[];
    int ISqlQuery.Skip => skip;
    int ISqlQuery.Take => take;
    ISqlQuery? ISqlQuery.UnionQuery => unionQuery;
    SqlUnionType ISqlQuery.UnionType => unionType;
    string? ISqlQuery.Where => whereCriteria.Count == 0 ? null : whereClause.ToString();

    /// <summary>
    ///   Formats SQL Query as string. If the query counts the records, the count query is in the same
    ///   string, after a semicolon, or after a line with <c>---</c> if the dialect doesn't have
    ///   <see cref="ISqlDialect.MultipleResultsets"/>. Don't split the string to run them separately, as the
    ///   query may contain such a line; use the overload with the count query for that.</summary>
    /// <param name="query">The query to format.</param>
    /// <param name="dialect">The target dialect.</param>
    /// <returns>
    ///   Formatted SELECT statement.</returns>
    /// <exception cref="ArgumentNullException">query is null.</exception>
    public static string ToString(ISqlQuery query, ISqlDialect dialect)
    {
        var text = ToString(query, dialect, out var countQuery);
        return countQuery is null ? text :
            text + (dialect.MultipleResultsets ? ";\n" : "\n---\n") + countQuery;
    }

    /// <summary>
    ///   Formats SQL Query and its count query as separate strings.</summary>
    /// <param name="query">The query to format.</param>
    /// <param name="dialect">The target dialect.</param>
    /// <param name="countQuery">The query that returns the number of records, if
    ///   <see cref="ISqlQuery.CountRecords"/> is true, otherwise null.</param>
    /// <returns>
    ///   Formatted SELECT statement, without the count query.</returns>
    /// <exception cref="ArgumentNullException">query is null.</exception>
    public static string ToString(ISqlQuery query, ISqlDialect dialect, out string? countQuery)
    {
        ArgumentNullException.ThrowIfNull(query);

        if (dialect is ISqlQueryToString sqlQueryToString)
            return sqlQueryToString.ToString(query, out countQuery);

        if (query is SqlQuery sqlQuery && sqlQuery.TryFormatPageByKey(dialect, out countQuery) is { } pageByKeyText)
            return pageByKeyText;

        return Format(query, dialect, out countQuery);
    }

    private static string Format(ISqlQuery query, ISqlDialect dialect, out string? countQuery)
    {
        countQuery = null;

        if (query.Columns.Count == 0)
            throw new InvalidOperationException("A query must select at least one column.");

        var whereClause = query.Where;
        var sb = new StringBuilder();

        // A UNION subquery must enclose the complete set expression, not only
        // its final SELECT leg.
        if (query.Parent != null && !query.OmitParens)
            sb.Append('(');

        if (query.UnionQuery != null)
        {
            sb.Append(query.UnionQuery.ToString());
            sb.Append("\n\n");
            sb.Append(dialect.UnionKeyword(query.UnionType));
            sb.Append("\n\n");
        }

        var skip = query.Skip;
        var take = query.Take;

        var orderBy = query.OrderBy.ToArray();

        string? extraWhere = null;

        bool useSkipKeyword = skip > 0 && dialect.CanUseSkipKeyword;
        bool useOffset = (skip > 0 || (take > 0 && !dialect.CanUseSkipKeyword && dialect.UseRowNum)) && 
            !useSkipKeyword && dialect.CanUseOffsetFetch;
        bool useRowNum = (skip > 0 || take > 0) && !useOffset && dialect.UseRowNum;
        bool useRowNumber = skip > 0 && !useSkipKeyword && !useOffset && !useRowNum && dialect.CanUseRowNumber;
        // Numbering distinct rows would make every row different, so they are numbered in an outer query.
        bool numberOutside = query.Distinct && (useRowNumber || (useRowNum && skip > 0));
        // the number of the row is not needed without a skip, and it would be an extra column in a subquery
        bool useRowNumTake = useRowNum && skip == 0;
        bool useSecondQuery = skip > 0 && !useSkipKeyword && !useRowNum && !useOffset && !useRowNumber;

        // OFFSET / FETCH (2012+) and ROW_NUMBER() (2005/2008) both require ORDER BY
        // in SQL Server. Fail fast with the same error as the fallback path instead
        // of generating SQL the server rejects with Msg 102. ServerType (not a type
        // check) so custom SQL Server dialects are covered too.
        if ((useOffset || useRowNumber) && orderBy.Length == 0 &&
            dialect.ServerType == nameof(ServerType.SqlServer))
            throw new InvalidOperationException("A query must be ordered by unique fields " +
                "to be able to skip records!");

        // The part of a union that comes before another one.
        bool isUnionPart = query.Parent is ISqlQuery parentQuery && ReferenceEquals(parentQuery.UnionQuery, query);
        // Limits at the end, and an order, are only allowed after the last part. The others are written as a derived table.
        bool wrapUnionPart = isUnionPart && !useRowNumber && !useRowNum && !useSecondQuery &&
            (skip > 0 || (take > 0 && (orderBy.Length > 0 || dialect.UseTakeAtEnd)));
        if (isUnionPart && skip == 0 && take == 0)
            orderBy = [];

        // The row number would be an extra column of a subquery or a union.
        bool hideRowNumber = (useRowNumber || (useRowNum && !useRowNumTake)) &&
            (query.Parent != null || query.UnionQuery != null);
        var outputColumns = hideRowNumber || wrapUnionPart || (numberOutside && useRowNumber) ?
            SqlQueryOutputColumns.TryCreate(query.Columns, dialect) : null;
        // Without a limit of the inner query the order is only in the number of the rows.
        var numberOrderBy = numberOutside && useRowNumber ? outputColumns?.GetOrderBy(orderBy, "x__distinct__") : null;

        if (wrapUnionPart)
            sb.Append("SELECT * FROM (");

        void appendFromWhereOrderByGroupByHaving(string? extraWhere, bool includeOrderBy)
        {
            if (!string.IsNullOrEmpty(query.From))
            {
                sb.Append(SqlKeywords.From);
                sb.Append(query.From);
            }

            if (extraWhere != null || !string.IsNullOrEmpty(whereClause))
            {
                sb.Append(SqlKeywords.Where);

                if (!string.IsNullOrEmpty(whereClause))
                    sb.Append(whereClause);

                if (extraWhere != null)
                {
                    if (!string.IsNullOrEmpty(whereClause))
                        sb.Append(" AND ");
                    sb.Append(extraWhere);
                }
            }

            if (!string.IsNullOrEmpty(query.GroupBy))
            {
                sb.Append(SqlKeywords.GroupBy);
                sb.Append(query.GroupBy);
            }

            if (!string.IsNullOrEmpty(query.Having))
            {
                sb.Append(SqlKeywords.Having);
                sb.Append(query.Having);
            }

            if (includeOrderBy && orderBy.Length > 0)
            {
                sb.Append(SqlKeywords.OrderBy);

                for (int i = 0; i < orderBy.Length; i++)
                {
                    if (i > 0)
                        sb.Append(", ");

                    sb.Append(orderBy[i]);
                }
            }
        }

        // skip requested?
        if (useRowNumber || useRowNum || useSecondQuery)
        {
            if (useRowNumber || useRowNum)
            {
                sb.Append("SELECT ");
                sb.Append(hideRowNumber && outputColumns is not null ? outputColumns.SelectList : "*");
                sb.Append(" FROM (\n");
                if (numberOutside)
                {
                    sb.Append("SELECT x__distinct__.*, ");
                    // when the inner query is ordered by something else than its columns, its order is all there is
                    sb.Append(useRowNum ? "ROWNUM AS x__rownum__" :
                        "ROW_NUMBER() OVER (ORDER BY " + (numberOrderBy ?? "(SELECT 0)") + ") AS x__num__");
                    sb.Append(" FROM (\n");
                }
            }
            else
            {
                if (orderBy.Length == 0)
                    throw new InvalidOperationException("A query must be ordered by unique fields " +
                        "to be able to skip records!");

                // this part is for servers that does not support paging at all (e.g. SQL 2000)
                const string AssignCmd = "@Value{0} = {1}";
                const string DeclareCmd = "DECLARE @Value{0} SQL_VARIANT;\n";
                const string Equality = "(({0} IS NULL AND @Value{1} IS NULL) OR ({0} = @Value{1}))";
                const string Greater = "(({0} IS NOT NULL AND @Value{1} IS NULL) OR ({0} > @Value{1}))";
                const string LessThan = "(({0} IS NULL AND @Value{1} IS NOT NULL) OR ({0} < @Value{1}))";

                // to skip records and bring back remaining, first select only keys of SKIP records in
                // the order requested. Find the sorted field values of last record.

                // For example, if actual query is
                // SELECT ID, A, B, C, D FROM TABLE WHERE X > Y ORDER BY ID. 
                // If SKIP is 5, need to skip first 5 records and continue from 6th.
                // For this, we need to execute a query like
                // DECLARE @ID SQL_VARIANT; SELECT TOP 5 @ID = ID FROM TABLE ORDER BY ID
                // and get ID of the 5th record. To get the records after 5th:
                // SELECT ID, A, B, C, D FROM TABLE WHERE ID > @ID AND X > Y ORDER BY ID
                // Here, @ID is the ID of the 5th record determined with prior query.

                // When there is more than one ordered field, for example when order is DATE, ID,
                // again we first find the DATE and ID values of the last record.
                // But, we can't simply write DATE > @DATE AND ID > @ID. 
                // Because this means query might not bring back records which has a bigger ID, even 
                // if their DATE value is smaller. The criteria that should be used is:
                // (DATE > @DATE) OR (DATE = @DATE AND ID > @ID)

                // Null is also another problem, as NULL comparison with any other value returns NULL.
                // To eliminate NULL comparison problems the final criteria should be:
                // ((DATE IS NOT NULL AND @DATE IS NULL) OR (DATE > @DATE)) OR 
                // ((ID IS NULL AND @ID IS NULL) OR (ID = @ID))
                // In the first line, NULL values are assumed to be sorted before NOT NULL values,
                // (which might not be the case for a few databases like FIREBIRD)
                // In the second line, we assume two NULL values are equal in order.

                // for second part of the query, e.g. records after first SKIP records
                var check = new StringBuilder();

                // sorted field names minus DESC
                var order = new string[orderBy.Length];

                // descending flag for sorted field names
                var desc = new bool[orderBy.Length];

                // scan all order list
                for (int i = 0; i < orderBy.Length; i++)
                {
                    // declare a SQL_VARIANT variable for all sorted fields
                    sb.AppendFormat(DeclareCmd, i);

                    string o = orderBy[i];
                    desc[i] = o.EndsWith(SqlKeywords.Desc, StringComparison.OrdinalIgnoreCase);

                    if (desc[i])
                        order[i] = o[..^SqlKeywords.Desc.Length];
                    else
                        order[i] = o;
                }

                sb.Append(SqlKeywords.Select);
                if (query.Distinct)
                    sb.Append(SqlKeywords.Distinct);

                sb.Append(dialect.TakeKeyword);
                sb.Append(' ');
                sb.Append(skip);
                sb.Append(' ');

                // @Value1 = SortedField1, @Value2 = SortedField2...
                for (int i = 0; i < order.Length; i++)
                {
                    if (i > 0)
                        sb.Append(',');
                    sb.AppendFormat(AssignCmd, i, order[i]);
                }

                appendFromWhereOrderByGroupByHaving(null, true);

                sb.Append(";\n");

                // the criteria to find records after the last one. it gets complexer as number of
                // sorted fields increase. For example, for A, B, C, D sorted fields:
                // (A > @A) OR 
                // (A = @A AND B > @B) OR 
                // (A = @A AND B = @B AND C > @C) OR
                // (A = @A AND B = @B AND C = @C AND D > @D)
                // NULL is ignored here for simplicity. As seen above, every line contains one more 
                // comparison the the one before that. First line number - 1 is equality and last 
                // one is greater than operator (or less than if descending)

                // opening paren of all lines
                check.Append('(');
                for (int statement = 0; statement < order.Length; statement++)
                {
                    if (statement > 0)
                        check.Append(" OR ");

                    // opening paren for this line
                    check.Append('(');

                    // write equality for line number minus 1 comparisons
                    for (int equality = 0; equality < statement; equality++)
                    {
                        if (equality > 0)
                            check.Append(" AND ");

                        // add equality operator with null checks
                        check.AppendFormat(Equality, order[equality], equality);
                    }

                    // add AND before GT/LT comparison. first line has no equality so no need for AND
                    if (statement > 0)
                        check.Append(" AND ");

                    if (desc[statement])
                        check.AppendFormat(LessThan, order[statement], statement);
                    else
                        check.AppendFormat(Greater, order[statement], statement);

                    check.Append(')');
                }

                check.Append(')');

                // determine this statement as filter for next query
                extraWhere = check.ToString();
            }
        }

        // actual SELECT query starts here
        sb.Append(SqlKeywords.Select);

        // DISTINCT is after them in databases that have both FIRST and SKIP keywords
        if (query.Distinct && !dialect.CanUseSkipKeyword)
            sb.Append(SqlKeywords.Distinct);

        // add TOP N if number of records to fetch is limited
        if (take == 0 && useRowNumber && numberOutside)
        {
            // ORDER BY is only allowed in a derived table with TOP
            sb.Append(dialect.TakeKeyword);
            sb.Append(' ');
            sb.Append(int.MaxValue);
            sb.Append(' ');
        }
        else if (take != 0 && (!useOffset) && (!useRowNum) && (useRowNumber || !dialect.UseTakeAtEnd))
        {
            sb.Append(dialect.TakeKeyword);
            sb.Append(' ');
            sb.Append(useRowNumber ? (skip + take) : take);
            sb.Append(' ');
        }

        if (useSkipKeyword)
        {
            sb.Append(dialect.SkipKeyword);
            sb.Append(' ');
            sb.Append(skip);
            if (query.Distinct)
                sb.Append(' ');
        }

        if (query.Distinct && dialect.CanUseSkipKeyword)
            sb.Append(SqlKeywords.Distinct);

        StringBuilder? selCount = null;
        if (query.Distinct)
            selCount = new StringBuilder();

        sb.Append('\n');

        var columns = query.Columns;

        // traverse selected columns
        int cidx = 0;
        foreach (var s in columns)
        {
            if (cidx > 0)
            {
                sb.Append(",\n");
                if (query.Distinct)
                    selCount!.Append(',');
            }

            sb.Append(s.Expression);

            if (query.Distinct)
                selCount!.Append(s.Expression);

            // write alias if any
            if (!string.IsNullOrEmpty(s.ColumnName))
            {
                sb.Append(SqlKeywords.As);
                var quoted = dialect.QuoteColumnAlias(s.ColumnName);
                sb.Append(quoted);
                if (query.Distinct)
                {
                    selCount!.Append(SqlKeywords.As);
                    selCount.Append(quoted);
                }
            }
            else if (outputColumns?.GetGeneratedName(cidx) is { } generatedName)
            {
                sb.Append(SqlKeywords.As);
                sb.Append(generatedName);
            }

            cidx++;
        }

        if ((useRowNumber || useRowNum) && !numberOutside && !useRowNumTake)
        {
            if (columns.Any())
                sb.Append(", ");

            if (useRowNum && orderBy.Length == 0)
                sb.Append("ROWNUM AS x__rownum__");
            else
            {
                sb.Append("ROW_NUMBER() OVER (ORDER BY ");

                if (orderBy.Length > 0)
                {
                    for (var i = 0; i < orderBy.Length; i++)
                    {
                        if (i > 0)
                            sb.Append(", ");

                        sb.Append(orderBy[i]);
                    }
                }

                sb.Append(") AS ");
                sb.Append(useRowNum ? "x__rownum__" : "x__num__");
            }
        }
        
        // write remaining parts of the select query
        // ORDER BY is not allowed in a derived table without TOP, and the row numbers have the order
        bool orderByRowNumber = useRowNumber && take == 0 && !numberOutside;
        appendFromWhereOrderByGroupByHaving(extraWhere, !orderByRowNumber);

        if (numberOutside)
            sb.Append(") x__distinct__");

        if (useRowNumber)
        {
            sb.Append(") x__results__ WHERE x__num__ > ");
            sb.Append(skip);
            if ((orderByRowNumber || numberOutside) && query.Parent == null && query.UnionQuery == null)
                sb.Append(" ORDER BY x__num__");
        }

        if (useRowNumTake)
        {
            sb.Append(") WHERE ROWNUM <= " + take);
        }
        else if (useRowNum)
        {
            sb.Append(") WHERE x__rownum__ > " + skip);
            if (take > 0)
                sb.Append(" AND ROWNUM <= " + take);
        }

        if (take != 0 && (!useRowNum) && (!useOffset) && !useRowNumber && dialect.UseTakeAtEnd)
        {
            sb.Append(' ');
            sb.Append(dialect.TakeKeyword);
            sb.Append(' ');
            sb.Append(take);
        }

        if (useOffset)
        {
            if (take == 0)
                sb.Append(string.Format(dialect.OffsetFormat, skip, take));
            else
                sb.Append(string.Format(dialect.OffsetFetchFormat, skip, take));
        }

        if (!string.IsNullOrEmpty(query.ForXml))
        {
            sb.Append(" FOR XML ");
            sb.Append(query.ForXml);
        }

        if (!string.IsNullOrEmpty(query.ForJson))
        {
            sb.Append(" FOR JSON ");
            sb.Append(query.ForJson);
        }

        if (wrapUnionPart)
            sb.Append(") x__part__");

        // sub queries should be enclosed in parenthesis
        if (query.Parent != null && !query.OmitParens)
            sb.Append(')');

        var text = sb.ToString();

        if (query.CountRecords)
        {
            sb.Clear();
            sb.Append(SqlKeywords.Select);
            sb.Append("count(*) ");

            if (query.Distinct)
            {
                sb.Append(SqlKeywords.From);
                sb.Append('(');
                sb.Append(SqlKeywords.Select);
                sb.Append(SqlKeywords.Distinct);
                sb.Append(selCount);
            }
            else if (!string.IsNullOrEmpty(query.GroupBy))
            {
                sb.Append(SqlKeywords.From);
                sb.Append('(');
                sb.Append(SqlKeywords.Select);
                sb.Append(" 1 as x__alias__x ");
            }

            appendFromWhereOrderByGroupByHaving(null, false);

            if (query.Distinct || (!string.IsNullOrEmpty(query.GroupBy)))
            {
                sb.Append(") x__alias__");
            }

            countQuery = sb.ToString();
        }

        return text;
    }

}
