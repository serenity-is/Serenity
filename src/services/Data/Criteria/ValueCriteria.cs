using System.Collections;

namespace Serenity.Data;

/// <summary>
/// Criteria object with one value
/// </summary>
/// <seealso cref="BaseCriteria" />
/// <remarks>
/// Initializes a new instance of the <see cref="ValueCriteria"/> class.
/// </remarks>
/// <param name="value">The value.</param>
public class ValueCriteria(object? value) : BaseCriteria
{
    private readonly object? value = Snapshot(value);

    private static object? Snapshot(object? value)
    {
        if (value is Array array)
            return array.Clone();

        var valueType = value?.GetType();
        if (value is IList && valueType?.IsGenericType == true &&
            valueType.GetGenericTypeDefinition() == typeof(List<>))
        {
            var toArray = valueType.GetMethod(nameof(List<int>.ToArray), Type.EmptyTypes)!;
            return toArray.Invoke(value, null);
        }

        return value is IEnumerable enumerable && value is not string
            ? enumerable.Cast<object?>().ToArray()
            : value;
    }

    /// <summary>
    /// Gets the value.
    /// </summary>
    /// <value>
    /// The value.
    /// </value>
    public object? Value => value;

    /// <summary>
    /// Gets the value as it was in the source, which is the same as <see cref="Value"/> except for a
    /// criteria read from JSON: a string that looks like a date is a <see cref="DateTime"/> in
    /// <see cref="Value"/>, and still the original string here. Use this one to compare with a text column.
    /// </summary>
    public object? RawValue
    {
        get => rawValue ?? value;
        init => rawValue = Snapshot(value);
    }

    private readonly object? rawValue;

    /// <summary>
    /// List values may be inlined into SQL instead of creating one parameter per
    /// item when the target server's reserved parameter budget would be exceeded.
    /// Only values with a safe dialect-aware literal representation are inlined.
    /// Other types (DateTime, bool, decimal, ...) stay parameterized and can
    /// still hit the parameter budget for very large lists.
    /// </summary>
    /// <remarks>
    /// The inlining decision uses the current query parameter count and a
    /// dialect-specific hard limit, reserving 500 parameters for query parts
    /// that have not rendered yet. Oracle lists over 1000 values are inlined
    /// independently of the bind-variable budget.
    /// </remarks>
    private const int ReservedParameterCount = 500;

    /// <summary>
    /// Oracle allows this many items in an IN list, whether they are literals or parameters.
    /// </summary>
    internal const int MaxOracleListLength = 1000;

    /// <summary>
    /// Converts the criteria to string.
    /// </summary>
    /// <param name="sb">The string builder.</param>
    /// <param name="query">The target query to add params to.</param>
    public override void ToString(StringBuilder sb, IQueryWithParams query)
    {
        // Constructor snapshots every non-string enumerable into an array,
        // so both the count check and rendering use stable immutable input.
        if (value is Array list)
            AppendList(sb, query, list, 0, list.Length);
        else
            sb.Append(AddParam(query, value).Name);
    }

    /// <summary>
    /// Appends a part of a list value in parentheses.
    /// </summary>
    /// <param name="sb">The string builder.</param>
    /// <param name="query">The target query to add params to.</param>
    /// <param name="list">The list, e.g. the value of this criteria.</param>
    /// <param name="start">Index of the first item to write.</param>
    /// <param name="count">Number of items to write.</param>
    internal static void AppendList(StringBuilder sb, IQueryWithParams query, Array list, int start, int count)
    {
        var inlineValues = ShouldInlineListValues(query, list.Length);

        sb.Append('(');
        for (var index = start; index < start + count; index++)
        {
            var item = list.GetValue(index);
            if (index > start)
                sb.Append(',');

            if (inlineValues)
            {
                if (IsIntegerType(item) || item is Enum)
                {
                    // Provably numeric, so inlining cannot inject SQL. Render
                    // with the invariant culture: current-culture digits
                    // would not parse server-side. Enum values are rendered
                    // using their underlying integral type to preserve ulong
                    // values above long.MaxValue.
                    sb.Append(FormatInteger(item!));
                    continue;
                }

                if (item is string s && CanInlineString(query, s))
                {
                    // Quoted literal with dialect-aware escaping: cannot
                    // inject, and dodges the parameter budget (see helper).
                    sb.Append(s.ToSql(query.Dialect));
                    continue;
                }

                if (item is Guid g)
                {
                    // Dialect-aware GUID literal; formatting accounts for
                    // dialect-specific GUID storage conventions.
                    sb.Append(((Guid?)g).ToSql(query.Dialect));
                    continue;
                }
            }
            sb.Append(AddParam(query, item).Name);
        }
        sb.Append(')');
    }

    /// <summary>
    /// Whether a string can be written as a literal. A backslash is an escape character in a MySQL
    /// literal, so it is only safe when the dialect was chosen for the query, as the default one may
    /// not be the one of the connection. Older code of an application may split the text of a query with
    /// a count query for a database without multiple result sets, so line breaks are not a part of it.
    /// Characters that the character set of a connection may not have are only written for the servers
    /// whose connections are always Unicode.
    /// </summary>
    private static bool CanInlineString(IQueryWithParams query, string value)
    {
        return CanBeLiteral(query, value) &&
            (query.Dialect.MultipleResultsets || value.AsSpan().IndexOfAny('\r', '\n') < 0);
    }

    internal static bool CanBeLiteral(IQueryWithParams query, string value)
    {
        var isDialectKnown = query is QueryWithParams { IsDialectOverridden: true };
        if (value.Contains('\\') &&
            query.Dialect.ServerType != nameof(ServerType.MySql) &&
            !isDialectKnown)
            return false;

        return (isDialectKnown && query.Dialect.ServerType is nameof(ServerType.SqlServer) or
            nameof(ServerType.Postgres) or nameof(ServerType.Sqlite)) ||
            SqlSyntax.IsPlainText(value);
    }

    private static bool IsIntegerType(object? k)
    {
        // Exactly the eight CLR integer types. bool, char, float, double and
        // nint / nuint are excluded: only decimal-digit rendering is safe to inline.
        return k is byte or sbyte or short or ushort or int or uint or long or ulong;
    }

    private static string FormatInteger(object value)
    {
        if (value is Enum enumValue)
            value = Convert.ChangeType(enumValue, Enum.GetUnderlyingType(enumValue.GetType()), CultureInfo.InvariantCulture);

        return Convert.ToString(value, CultureInfo.InvariantCulture)!;
    }

    private static bool ShouldInlineListValues(IQueryWithParams query, int listCount)
    {
        var serverType = query.Dialect.ServerType;

        // Oracle lists over the 1000 item limit, which BinaryCriteria writes in parts,
        // are inlined independently of the bind-variable budget.
        if (serverType == nameof(ServerType.Oracle) && listCount > MaxOracleListLength)
            return true;

        // Reserve the same fixed headroom for query parts that may render later.
        var parameterLimit = serverType switch
        {
            nameof(ServerType.SqlServer) => 2100,
            // Microsoft.Data.Sqlite uses a current SQLite version with a 32766
            // variable limit by default.
            nameof(ServerType.Sqlite) => 32766,
            nameof(ServerType.Postgres) or nameof(ServerType.MySql) or nameof(ServerType.Oracle) => 65535,
            nameof(ServerType.Firebird) => 32767,
            _ => 0
        };

        if (parameterLimit == 0)
            return false;

        var currentParameterCount = query.Params?.Count ?? 0;
        var inlineAtCount = parameterLimit - ReservedParameterCount;
        return currentParameterCount + (long)listCount > inlineAtCount;
    }

    internal static Parameter AddParam(IQueryWithParams query, object? value)
    {
        var param = query.AutoParam();
        query.AddParam(param.Name, value);
        return param;
    }
}
