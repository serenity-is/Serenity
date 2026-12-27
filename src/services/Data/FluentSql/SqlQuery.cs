namespace Serenity.Data;

/// <summary>
/// SQL query string builder that supports SELECT statements with paging, joins,
/// unions, grouping, ordering, and sub queries.
/// </summary>
/// <seealso cref="QueryWithParams" />
/// <seealso cref="IFilterableQuery" />
/// <seealso cref="IGetExpressionByName" />
/// <seealso cref="ISqlQuery" />
/// <seealso cref="ISqlQueryExtensible" />
public partial class SqlQuery : QueryWithParams, ISqlQuery, IFilterableQuery, IGetExpressionByName,
    ISqlQueryExtensible
{
    private Dictionary<string, IHaveJoins>? aliasWithJoins;
    private List<Column> columns;
    private bool countRecords;
    private bool distinct;
    private bool omitParens;
    private StringBuilder from;
    private StringBuilder? having;
    private StringBuilder? groupBy;
    private List<string>? orderBy;
    private string? forXml;
    private string? forJson;
    private int skip;
    private int take;
    private List<ICriteria> whereCriteria = [];
    private StringBuilder whereClause = new();
    private int intoIndex = -1;
    private List<object> into = [];
    private List<object> fromSources = [];
    private SqlQuery? unionQuery;
    private SqlUnionType unionType;

    internal bool HasUnion => unionQuery is not null;


    /// <summary>
    /// Creates a new SqlQuery instance.
    /// </summary>
    public SqlQuery()
    {
        columns = [];
        from = new StringBuilder();
    }

    /// <summary>
    /// Sets DISTINCT flag.
    /// </summary>
    /// <param name="distinct">Distinct flag.</param>
    /// <returns>The query itself.</returns>
    public SqlQuery Distinct(bool distinct)
    {
        BeforeModify();
        this.distinct = distinct;

        return this;
    }

    /// <summary>
    /// Adds a FOR XML statement to the query.
    /// </summary>
    /// <param name="forXml">FOR XML type, usually "RAW".</param>
    /// <returns>The query itself.</returns>
    public SqlQuery ForXml(string forXml)
    {
        BeforeModify();
        this.forXml = forXml;
        return this;
    }

    /// <summary>
    /// Adds a FOR JSON statement to the query.
    /// </summary>
    /// <param name="forJson">FOR JSON type, usually "auto".</param>
    /// <returns>The query itself.</returns>
    public SqlQuery ForJson(string forJson = "AUTO")
    {
        BeforeModify();
        this.forJson = forJson;
        return this;
    }

    /// <summary>
    /// Adds a table to the FROM statement. When it is called more than once, puts a comma
    /// between table names (cross join)
    /// </summary>
    /// <param name="table">Table name</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="ArgumentNullException">table is null or empty.</exception>
    public SqlQuery From(string table)
    {
        if (string.IsNullOrEmpty(table))
            throw new ArgumentNullException(nameof(table));

        BeforeModify();

        AppendFromTable(table);

        return this;
    }

    private void AppendFromTable(string table)
    {
        if (from.Length > 0)
        {
            from.Append(", ");
            hasOtherSources = true;
        }

        from.Append(SqlSyntax.AutoBracketValid(table, Dialect()));
    }

    /// <summary>
    /// Adds a table to the FROM statement with an alias. 
    /// When it is called more than once, puts a comma between table names (cross join)
    /// </summary>
    /// <param name="table">Table</param>
    /// <param name="alias">Alias for the table</param>
    /// <returns>The query itself.</returns>
    public SqlQuery From(string table, IAlias alias)
    {
        ArgumentNullException.ThrowIfNull(alias);

        if (string.IsNullOrEmpty(table))
            throw new ArgumentNullException(nameof(table));

        BeforeModify();

        return FromAliasedTable(table, alias);
    }

    private SqlQuery FromAliasedTable(string table, IAlias alias)
    {
        if (string.IsNullOrEmpty(table))
            throw new ArgumentNullException(nameof(table));

        if (GetAliasExpression(alias.Name) is not null)
            throw new ArgumentOutOfRangeException(nameof(alias), string.Format("{0} alias is used more than once in the query!", alias.Name));

        if (alias is IHasDialect hasDialect && !IsDialectOverridden)
        {
            var aliasDialect = hasDialect.Dialect;
            ArgumentNullException.ThrowIfNull(aliasDialect);
            SetDialect(aliasDialect);
        }

        AppendFromTable(table);

        from.Append(' ');
        from.Append(AliasExtensions.JoinNameWithHints(alias));

        SetAliasExpression(alias.Name, table + " " + AliasExtensions.JoinNameWithHints(alias));

        if (alias is IHaveJoins haveJoins)
            AddJoinSource(alias.Name, haveJoins);

        fromSources.Add(alias);

        return this;
    }

    /// <summary>
    /// Adds a table to the FROM statement, with given short name.
    /// </summary>
    /// <param name="alias">Alias that contains table name and short name.</param>
    /// <returns>The query itself.</returns>
    /// <remarks>This overload requires that alias has a table name.</remarks>
    public SqlQuery From(IAlias alias)
    {
        ArgumentNullException.ThrowIfNull(alias);

        if (string.IsNullOrEmpty(alias.Table))
            throw new ArgumentOutOfRangeException("alias.table");

        return From(alias.Table, alias);
    }

    /// <summary>
    /// Adds a subquery to the FROM statement, with given short name.
    /// </summary>
    /// <param name="subQuery">A subquery</param>
    /// <param name="alias">Alias that contains the short name.</param>
    /// <returns>The query itself.</returns>
    /// <remarks>This overload requires that alias has a table name.
    /// The subquery must share the same root query (usually built via this
    /// query's SubQuery() method). An unrelated query's parameters are not
    /// available here, so embedding it may produce completely invalid results.
    /// Independent queries without parameters are safe to embed.</remarks>
    /// <exception cref="InvalidOperationException">subQuery is an independent
    /// query with auto parameters.</exception>
    public SqlQuery From(ISqlQuery subQuery, IAlias alias)
    {
        ArgumentNullException.ThrowIfNull(subQuery);

        ArgumentNullException.ThrowIfNull(alias);

        // Rendered first: auto parameters only materialize at render time, so a
        // freshly built subquery reports no autos until this ToString runs.
        var text = subQuery.Parent != null && !subQuery.OmitParens ?
            subQuery.ToString()! : "(" + subQuery + ")";

        this.ThrowIfUnsharedSubQueryWithAutoParams(subQuery);

        BeforeModify();

        return FromAliasedTable(text, alias);
    }

    /// <summary>
    /// Gets the source expression for a column name in the query.
    /// </summary>
    /// <param name="columnName">Column name.</param>
    /// <returns>Expression or null if not found.</returns>
    /// <remarks>This function uses a linear search in column list, so use with caution.</remarks>
    string? IGetExpressionByName.GetExpression(string columnName)
    {
        ArgumentNullException.ThrowIfNull(columnName);

        Column? fieldInfo = columns.Find(
            column => (column.ColumnName != null && string.Equals(column.ColumnName, columnName, StringComparison.OrdinalIgnoreCase)) ||
                 (string.IsNullOrEmpty(column.ColumnName) && string.Equals(column.Expression, columnName, StringComparison.OrdinalIgnoreCase)));

        if (fieldInfo == null)
            return null;
        return fieldInfo.Expression;
    }

    /// <summary>
    /// Adds a field name or an SQL expression to the GROUP BY clause.
    /// </summary>
    /// <param name="expression">Array of fields or expressions.</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="ArgumentNullException">expression is null or empty.</exception>
    public SqlQuery GroupBy(string expression)
    {
        if (string.IsNullOrEmpty(expression))
            throw new ArgumentNullException(nameof(expression));

        BeforeModify();

        if (groupBy == null || groupBy.Length == 0)
            groupBy = new StringBuilder(expression);
        else
            groupBy.Append(", ").Append(expression);

        EnsureJoinsInExpression(expression);

        return this;
    }

    /// <summary>
    /// Adds a field of a given table alias to the GROUP BY clause.
    /// </summary>
    /// <param name="alias">A table alias that will be prepended to the field name with "." between</param>
    /// <param name="fieldName">A field name of the aliased table.</param>
    /// <returns>The query itself.</returns>
    public SqlQuery GroupBy(IAlias alias, string fieldName)
    {
        ArgumentNullException.ThrowIfNull(alias);

        if (string.IsNullOrEmpty(fieldName))
            throw new ArgumentNullException(nameof(fieldName));

        return GroupBy(alias.NameDot + fieldName);
    }

    /// <summary>
    /// Adds an SQL expression to the GROUP BY clause.
    /// </summary>
    /// <param name="expression">Array of fields or expressions.</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="ArgumentNullException">expression is null or empty.</exception>
    public SqlQuery Having(string expression)
    {
        if (string.IsNullOrEmpty(expression))
            throw new ArgumentNullException(nameof(expression));

        BeforeModify();

        if (having == null)
            having = new StringBuilder(expression);
        else
            having.Append(SqlKeywords.And).Append(expression);

        EnsureJoinsInExpression(expression);

        return this;
    }

    /// <summary>
    /// Adds a field name or an SQL expression to the ORDER BY clause.
    /// </summary>
    /// <param name="expression">A field or an SQL expression.</param>
    /// <param name="desc">True to add " DESC" keyword to the expression.</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="ArgumentNullException">expression is null or empty.</exception>
    public SqlQuery OrderBy(string expression, bool desc = false)
    {
        if (string.IsNullOrEmpty(expression))
            throw new ArgumentNullException(nameof(expression));

        BeforeModify();

        if (desc)
            expression = AppendDescIfMissing(expression);

        orderBy ??= [];

        orderBy.Add(expression);

        EnsureJoinsInExpression(expression);

        return this;
    }

    /// <summary>
    /// Adds a field of a given table alias to the ORDER BY clause.
    /// </summary>
    /// <param name="alias">A table alias that will be prepended to the field name with "." between</param>
    /// <param name="fieldName">A field name of the aliased table.</param>
    /// <param name="desc">True to add " DESC" keyword to the expression.</param>
    /// <returns>The query itself.</returns>
    public SqlQuery OrderBy(IAlias alias, string fieldName, bool desc = false)
    {
        ArgumentNullException.ThrowIfNull(alias);

        if (string.IsNullOrEmpty(fieldName))
            throw new ArgumentNullException(nameof(fieldName));

        return OrderBy(alias.NameDot + fieldName, desc);
    }

    /// <summary>
    /// Inserts a field name or an SQL expression to the start of ORDER BY clause.
    /// </summary>
    /// <param name="expression">A field or an SQL expression.</param>
    /// <param name="desc">True to add a " DESC" suffix.</param>
    /// <returns>The query itself.</returns>
    /// <remarks>This method is designed to help apply user defined orders 
    /// (for example by clicking headers on a grid) to a query with
    /// existing order.
    /// SQL server throws an error if a field is used more than once in ORDER BY
    /// expression, so this function first removes normal and DESC versions of 
    /// the expression from the ORDER BY statement.
    /// </remarks>
    public SqlQuery OrderByFirst(string expression, bool desc = false)
    {
        if (string.IsNullOrEmpty(expression))
            throw new ArgumentNullException(nameof(expression));

        BeforeModify();

        if (desc)
            expression = AppendDescIfMissing(expression);

        orderBy ??= [];

        string search = (expression ?? "").Trim();
        orderBy.RemoveAll(x => string.Compare((x ?? "").Trim(), search, StringComparison.OrdinalIgnoreCase) == 0);

        if (search.EndsWith(" DESC", StringComparison.OrdinalIgnoreCase))
            search = search[0..^5].Trim();
        else
            search += " DESC";

        orderBy.RemoveAll(x => string.Compare((x ?? "").Trim(), search, StringComparison.OrdinalIgnoreCase) == 0);

        if (orderBy.Count > 0)
            orderBy.Insert(0, expression!);
        else
            orderBy.Add(expression!);

        EnsureJoinsInExpression(expression!);

        return this;
    }

    private static string AppendDescIfMissing(string expression)
    {
        var trimmed = expression.TrimEnd();
        const string desc = "DESC";
        if (trimmed.EndsWith(desc, StringComparison.OrdinalIgnoreCase) &&
            (trimmed.Length == desc.Length || char.IsWhiteSpace(trimmed[trimmed.Length - desc.Length - 1])))
            return expression;

        return expression + SqlKeywords.Desc;
    }

    /// <summary>
    /// Adds a field name or an SQL expression to the SELECT statement.
    /// </summary>
    /// <param name="expression">A field or an SQL expression.</param>
    /// <returns>The query itself.</returns>
    /// <remarks>No column name is used for the field or expression.</remarks>
    /// <exception cref="ArgumentNullException">expression is null or empty.</exception>
    public SqlQuery Select(string expression)
    {
        if (string.IsNullOrEmpty(expression))
            throw new ArgumentNullException(nameof(expression));

        AddColumn(new Column(expression, null, intoIndex, null));

        EnsureJoinsInExpression(expression);

        return this;
    }

    /// <summary>
    /// Adds a field of a given table alias to the SELECT statement.
    /// </summary>
    /// <param name="alias">A table alias that will be prepended to the field name with "." between</param>
    /// <param name="fieldName">A field name of the aliased table.</param>
    /// <returns>The query itself.</returns>
    /// <remarks>No column name is used for the field or expression.</remarks>
    public SqlQuery Select(IAlias alias, string fieldName)
    {
        ArgumentNullException.ThrowIfNull(alias);

        if (string.IsNullOrEmpty(fieldName))
            throw new ArgumentNullException(nameof(fieldName));

        string expression = alias.NameDot + fieldName;

        AddColumn(new Column(expression, null, intoIndex, null));

        EnsureJoinsInExpression(expression);

        return this;
    }

    /// <summary>
    /// Adds a field name or expression to the SELECT statement with a column name
    /// </summary>
    /// <param name="expression">A field name or SQL expression.</param>
    /// <param name="columnName">A column name.</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="ArgumentNullException">expression or columnName is null or empty.</exception>
    public SqlQuery Select(string expression, string columnName)
    {
        if (string.IsNullOrEmpty(expression))
            throw new ArgumentNullException(nameof(expression));

        if (string.IsNullOrEmpty(columnName))
            throw new ArgumentNullException(nameof(columnName));

        AddColumn(new Column(expression, columnName, intoIndex, null));

        EnsureJoinsInExpression(expression);

        return this;
    }

    /// <summary>
    /// Adds a field of a given table alias to the SELECT statement with a column name.
    /// </summary>
    /// <param name="alias">A table alias that will be prepended to the field name with "." between</param>
    /// <param name="fieldName">A field name of the aliased table.</param>
    /// <param name="columnName">A column name</param>
    /// <returns>The query itself.</returns>
    public SqlQuery Select(IAlias alias, string fieldName, string columnName)
    {
        ArgumentNullException.ThrowIfNull(alias);

        if (string.IsNullOrEmpty(fieldName))
            throw new ArgumentNullException(nameof(fieldName));

        if (string.IsNullOrEmpty(columnName))
            throw new ArgumentNullException(nameof(columnName));

        var expression = alias.NameDot + fieldName;

        AddColumn(new Column(expression, columnName, intoIndex, null));

        EnsureJoinsInExpression(expression);

        return this;
    }

    /// <summary>
    /// Adds a subquery to the SELECT statement.
    /// </summary>
    /// <param name="expression">A subquery. Must share the same root query
    /// (usually built via this query's SubQuery() method); an unrelated
    /// query's parameters are not available here, so embedding it may produce
    /// completely invalid results.</param>
    /// <param name="columnName">A column name</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="InvalidOperationException">expression is an independent
    /// query with auto parameters.</exception>
    public SqlQuery Select(ISqlQuery expression, string columnName)
    {
        ArgumentNullException.ThrowIfNull(expression);

        if (string.IsNullOrEmpty(columnName))
            throw new ArgumentNullException(nameof(columnName));

        // Rendered first: auto parameters only materialize at render time, so a
        // freshly built subquery reports no autos until this ToString runs.
        var text = expression.ToString()!;

        this.ThrowIfUnsharedSubQueryWithAutoParams(expression);

        BeforeModify();

        Select(text, columnName);

        return this;
    }

    /// <summary>
    /// Adds a subquery to the SELECT statement.
    /// </summary>
    /// <param name="expression">A subquery. Must share the same root query
    /// (usually built via this query's SubQuery() method); an unrelated
    /// query's parameters are not available here, so embedding it may produce
    /// completely invalid results.</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="InvalidOperationException">expression is an independent
    /// query with auto parameters.</exception>
    public SqlQuery Select(ISqlQuery expression)
    {
        ArgumentNullException.ThrowIfNull(expression);

        // Rendered first: auto parameters only materialize at render time, so a
        // freshly built subquery reports no autos until this ToString runs.
        var text = expression.ToString()!;

        this.ThrowIfUnsharedSubQueryWithAutoParams(expression);

        BeforeModify();

        Select(text);

        return this;
    }

    /// <summary>
    /// Adds field names or SQL expressions to the SELECT statement.
    /// </summary>
    /// <param name="expressions">Fields or SQL expressions.</param>
    /// <returns>The query itself.</returns>
    /// <remarks>No aliases are used for the fields or expressions.</remarks>
    public SqlQuery SelectMany(params string[] expressions)
    {
        ArgumentNullException.ThrowIfNull(expressions);

        foreach (var s in expressions)
            Select(s);

        return this;
    }

    /// <summary>
    /// Removes the selected columns, e.g. to select others from the same sources, filters and joins.
    /// </summary>
    /// <returns>The query itself.</returns>
    public SqlQuery ClearSelect()
    {
        BeforeModify();
        columns = [];
        into = [];
        intoIndex = -1;
        distinct = false;
        return this;
    }

    /// <summary>
    /// Removes the ORDER BY expressions.
    /// </summary>
    /// <returns>The query itself.</returns>
    public SqlQuery ClearOrderBy()
    {
        BeforeModify();
        orderBy = null;
        return this;
    }

    /// <summary>
    /// Gets current SKIP value.
    /// </summary>
    /// <returns>SKIP value.</returns>
    public int Skip()
    {
        return skip;
    }

    /// <summary>
    /// Sets SKIP value. Used for paging.
    /// </summary>
    /// <param name="skipRows">Number of rows to skip (server dependant implementation)</param>
    /// <returns>The query itself.</returns>
    public SqlQuery Skip(int skipRows)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(skipRows);
        BeforeModify();
        skip = skipRows;
        return this;
    }

    /// <summary>
    /// Creates a new query that shares parameter storage and dialect with this query tree.
    /// </summary>
    /// <returns>
    /// A new query that shares parameters.</returns>
    public SqlQuery SubQuery()
    {
        return CreateSubQuery<SqlQuery>();
    }

    /// <summary>
    /// Gets TAKE/TOP value.
    /// </summary>
    /// <returns>TAKE/TOP value.</returns>
    public int Take()
    {
        return take;
    }

    /// <summary>
    /// Sets TAKE/TOP value. Used for paging.
    /// </summary>
    /// <param name="rowCount">Number of rows to take.</param>
    /// <returns>The query itself.</returns>
    public SqlQuery Take(int rowCount)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(rowCount);
        BeforeModify();
        take = rowCount;
        return this;
    }

    /// <summary>
    /// Gets current query text.
    /// </summary>
    public string Text => ToString();

    /// <summary>
    /// Adds a union to query with the specified union type.
    /// </summary>
    /// <param name="unionType">Type of the union.</param>
    /// <returns>The query itself.</returns>
    /// <remarks>
    /// This saves the current SELECT as one leg of the UNION and starts a new
    /// SELECT leg. <see cref="Skip(int)"/>, <see cref="Take(int)"/> and
    /// <see cref="OrderBy(string, bool)"/> of a leg that is followed by another
    /// one apply to that leg. After the last leg, the order applies to the
    /// combined result, and so does paging in databases that write it at the end
    /// of the statement, e.g. with LIMIT or OFFSET. A TOP only applies to the
    /// last leg. <see cref="CountRecords"/> counts the last leg. To page or count
    /// the complete UNION in every database, use it as a subquery in a parent
    /// query and set those options on the parent query.
    /// </remarks>
    public SqlQuery Union(SqlUnionType unionType = SqlUnionType.Union)
    {
        BeforeModify();
        unionQuery = Clone();
        unionQuery.countRecords = false;
        unionQuery.omitParens = true;
        unionQuery.parent = this;
        unionQuery.ResetAliasExpressions(localOnly: true);
        unionQuery.parameters = null;

        this.unionType = unionType;
        columns = [];
        from = new StringBuilder();
        ResetAliasExpressions(localOnly: true);
        aliasWithJoins = null;
        distinct = false;
        having = null;
        groupBy = null;
        orderBy = null;
        forXml = null;
        forJson = null;
        skip = 0;
        take = 0;
        whereCriteria = [];
        whereClause = new StringBuilder();
        intoIndex = -1;
        into = [];
        fromSources = [];
        return this;
    }

    /// <summary>
    /// Adds a criteria to the WHERE clause.
    /// </summary>
    /// <param name="criteria">The criteria to add.</param>
    /// <returns>The query itself.</returns>
    public SqlQuery Where(ICriteria? criteria)
    {
        if (criteria is null || criteria.IsEmpty)
            return this;

        BeforeModify();
        var sql = criteria.ToString(this);
        EnsureJoinsInExpression(sql);
        if (whereCriteria.Count > 0)
            whereClause.Append(SqlKeywords.And);
        whereClause.Append(sql);
        whereCriteria.Add(criteria);

        return this;
    }

    string IFilterableQuery.GetWhereClause() => whereClause.ToString();

    void IFilterableQuery.Where(ICriteria? criteria) => Where(criteria);

    IReadOnlyList<ICriteria> IFilterableQuery.GetWhereCriteria() => whereCriteria.AsReadOnly();

    /// <summary>
    /// Sets the dialect (SQL server type / version) for query.
    /// </summary>
    /// <param name="dialect">The dialect to use.</param>
    /// <returns>The query itself.</returns>
    /// <exception cref="ArgumentNullException">dialect is null.</exception>
    public SqlQuery Dialect(ISqlDialect dialect)
    {
        SetDialect(dialect);

        return this;
    }

    /// <summary>
    /// Sets the omit parens flag, e.g. to exclude parens.
    /// Parens are normally only included for sub queries.
    /// </summary>
    /// <param name="value">Value</param>
    /// <returns>The query itself.</returns>
    public SqlQuery OmitParens(bool value = true)
    {
        BeforeModify();
        omitParens = value;
        return this;
    }

    /// <summary>
    /// Gets/sets the flag to get the total record count when paging is used by SKIP/TAKE. 
    /// A secondary query without SKIP/TAKE is generated to get total record count, 
    /// when this property is true.
    /// </summary>
    public bool CountRecords
    {
        get { return countRecords; }
        set
        {
            if (countRecords != value)
            {
                BeforeModify();
                countRecords = value;
            }
        }
    }

    object? ISqlQueryExtensible.FirstIntoRow => into.Count > 0 ? into[0] : null;

    IReadOnlyList<Column> ISqlQueryExtensible.Columns => columns.AsReadOnly();

    IReadOnlyList<object> ISqlQueryExtensible.IntoRows => into.AsReadOnly();

    IReadOnlyList<object> ISqlQueryExtensible.FromSources => fromSources.AsReadOnly();

    IEnumerable<object> ISqlQueryExtensible.JoinSources
    {
        get
        {
            if (aliasWithJoins is null)
                return [];

            return aliasWithJoins.Values;
        }
    }

    object? ISqlQueryExtensible.CurrentIntoRow =>
        intoIndex >= 0 && intoIndex < into.Count ? into[intoIndex] : null;

    private void AddJoinSource(string alias, IHaveJoins haveJoins)
    {
        (aliasWithJoins ??= new(StringComparer.OrdinalIgnoreCase))[alias] = haveJoins;

        // Declared joins are only registered when a field using them is selected or
        // filtered on, which may happen after an auto alias is allocated.
        if (haveJoins.Joins is { Count: > 0 } joins)
            ReserveAliases(joins.Keys);
    }

    int ISqlQueryExtensible.GetSelectIntoIndex(IField field)
    {
        return columns.FindIndex(
            delegate (Column s) { return s.IntoField == field; });
    }

    void ISqlQueryExtensible.IntoRowSelection(object? row) => IntoRowSelection(row);

    private void IntoRowSelection(object? row)
    {
        BeforeModify();

        if (row == null)
            intoIndex = -1;
        else
        {
            intoIndex = into.IndexOf(row);
            if (intoIndex == -1)
            {
                into.Add(row);
                intoIndex = into.Count - 1;
            }
        }
    }

    private void AddColumn(Column column)
    {
        BeforeModify();
        columns.Add(column);
    }

    /// <summary>
    /// Holds information about a column in SELECT clause.
    /// </summary>
    /// <remarks>
    /// Initializes a new instance of the <see cref="Column"/> class.
    /// </remarks>
    /// <param name="expression">The expression.</param>
    /// <param name="columnName">Name of the column.</param>
    /// <param name="intoRow">The select into row index.</param>
    /// <param name="intoField">The select into field.</param>
    public class Column(string expression, string? columnName, int intoRow, object? intoField)
    {
        /// <summary>Field or expression</summary>
        public readonly string Expression = expression;
        /// <summary>Column name</summary>
        public readonly string? ColumnName = columnName;
        /// <summary>Used by entity system when more than one entity is used as a target</summary>
        public readonly int IntoRowIndex = intoRow;
        /// <summary>Used by entity system, to determine which field this column value will be read into</summary>
        public readonly object? IntoField = intoField;

        /// <summary>
        /// Initializes a new instance of the <see cref="Column"/> class.
        /// </summary>
        /// <param name="query">The query.</param>
        /// <param name="expression">The expression.</param>
        /// <param name="columnName">Name of the column.</param>
        /// <param name="intoField">The select into field.</param>
        public Column(SqlQuery query, string expression, string? columnName, object? intoField)
            : this(expression, columnName, query.intoIndex, intoField)
        {
            query.AddColumn(this);
        }
    }
}
