using System.Collections;
using System.Data.Common;
using TSQL.Statements;
using TSQL.Tokens;

namespace Serenity.Testing;

public class MockDbDataReader : DbDataReader
{
    protected bool closed;
    protected int index = -1;
    protected string[] props;
    protected object[][] values;

    public MockDbDataReader()
    {
        values = [];
        props = [];
    }

    public MockDbDataReader(IEnumerable<IDictionary<string, object>> items,
        params string[] props)
    {
        ArgumentNullException.ThrowIfNull(items);

        this.props = props;
        values = [.. items.Select(item => props.Select(p =>
                item.TryGetValue(p, out var o) ? o : null).ToArray())];
    }

    public MockDbDataReader(params object[] anonymousItems) : this((string?)null, anonymousItems)
    {
    }

    public MockDbDataReader(string? commandText, params object[] anonymousItems)
    {
        string[]? columnNames = null;
        if (!string.IsNullOrEmpty(commandText))
            columnNames = ParseSelectFieldAliases(commandText)?.ToArray();

        (props, values) = MapAnonymousRows(columnNames, anonymousItems);
    }

    /// <summary>
    /// Creates a reader with the specified column names in order, mapping each anonymous
    /// item's properties to them by name (case insensitive). Properties that do not match
    /// a column are ignored, and columns without a matching property are read as DBNull.
    /// </summary>
    /// <param name="columnNames">The column names in reader order.</param>
    /// <param name="anonymousItems">The anonymous items.</param>
    public MockDbDataReader(IEnumerable<string> columnNames, object[] anonymousItems)
    {
        ArgumentNullException.ThrowIfNull(columnNames);

        (props, values) = MapAnonymousRows([.. columnNames], anonymousItems);
    }

    /// <summary>
    /// Creates a reader with the specified column names in order, mapping each dictionary
    /// entry to them by key (case insensitive). Missing keys are read as DBNull.
    /// </summary>
    /// <param name="columnNames">The column names in reader order.</param>
    /// <param name="items">The dictionary items.</param>
    public MockDbDataReader(IEnumerable<string> columnNames, IEnumerable<IDictionary<string, object?>> items)
    {
        ArgumentNullException.ThrowIfNull(columnNames);
        ArgumentNullException.ThrowIfNull(items);

        props = [.. columnNames];
        values = [.. items.Select(item =>
        {
            var byName = new Dictionary<string, object?>(item, StringComparer.OrdinalIgnoreCase);
            return props.Select(p => byName.TryGetValue(p, out var o) ? o : null).ToArray();
        })];
    }

    private static (string[] Props, object[][] Values) MapAnonymousRows(
        string[]? columnNames, object[] anonymousItems)
    {
        ArgumentNullException.ThrowIfNull(anonymousItems);

        if (anonymousItems.Length == 0)
        {
            if (columnNames == null)
                throw new ArgumentException(
                    "Reader shape can't be inferred from an empty item list. Pass at least one item, or specify the column names explicitly.",
                    nameof(anonymousItems));

            return (columnNames, Array.Empty<object[]>());
        }

        var sample = anonymousItems.First();
        if (anonymousItems.Any(x => x == null || x.GetType() != sample.GetType()))
            throw new ArgumentOutOfRangeException(nameof(anonymousItems),
                "All items passed to mock data reader constructor must be of same type!");

        var properties = sample.GetType().GetProperties(BindingFlags.Public | BindingFlags.Instance);

        if (columnNames == null)
        {
            var names = properties.Select(x => x.Name).ToArray();
            var allValues = anonymousItems.Select(item =>
                properties.Select(p => p.GetValue(item)).ToArray()).ToArray();
            return (names, allValues);
        }

        var byName = properties.ToDictionary(x => x.Name, StringComparer.OrdinalIgnoreCase);
        var matching = columnNames.Select(x => byName.TryGetValue(x, out var p) ? p : null).ToArray();
        var mappedValues = anonymousItems.Select(item =>
            matching.Select(p => p?.GetValue(item)).ToArray()).ToArray();
        return (columnNames, mappedValues);
    }

    public override object this[int i] => index >= 0 && index < values.Length ? (values[index][i] ?? DBNull.Value) :
        throw new InvalidOperationException("No data exists for the row/column.");

    public override object this[string name] => this[GetOrdinal(name)];

    public override int Depth => 0;
    public override bool IsClosed => closed;
    public override int RecordsAffected => values.Length;
    public override int FieldCount => props.Length;

    public override bool HasRows => throw new NotImplementedException();

    public override void Close()
    {
        closed = true;
    }

    public override ValueTask DisposeAsync()
    {
        Dispose();
        GC.SuppressFinalize(this);
        return ValueTask.CompletedTask;
    }

    public override bool GetBoolean(int i)
    {
        return (bool)this[i];
    }

    public override byte GetByte(int i)
    {
        return (byte)this[i];
    }

    public override long GetBytes(int i, long fieldOffset, byte[] buffer, int bufferoffset, int length)
    {
        if (this[i] is not byte[] data)
            throw new NotImplementedException();

        if (buffer == null)
            return data.Length;

        var count = Math.Min(length, data.Length - (int)fieldOffset);
        Array.Copy(data, (int)fieldOffset, buffer, bufferoffset, count);
        return count;
    }

    public override char GetChar(int i)
    {
        return (char)this[i];
    }

    public override long GetChars(int i, long fieldoffset, char[] buffer, int bufferoffset, int length)
    {
        return (long)this[i];
    }

    public override string GetDataTypeName(int i)
    {
        return "string";
    }

    public override DateTime GetDateTime(int i)
    {
        return (DateTime)this[i];
    }

    public override decimal GetDecimal(int i)
    {
        return (decimal)this[i];
    }

    public override double GetDouble(int i)
    {
        return (double)this[i];
    }

    public override Type GetFieldType(int i)
    {
        return values?.FirstOrDefault()?[i]?.GetType() ?? typeof(object);
    }

    public override float GetFloat(int i)
    {
        return (float)this[i];
    }

    public override Guid GetGuid(int i)
    {
        return (Guid)this[i];
    }

    public override short GetInt16(int i)
    {
        return (short)this[i];
    }

    public override int GetInt32(int i)
    {
        return (int)this[i];
    }

    public override long GetInt64(int i)
    {
        return (long)this[i];
    }

    public override string GetName(int i)
    {
        return props[i];
    }

    /// <summary>
    /// Gets the index of a column. As in the readers of the database providers, a column with the same casing
    /// is preferred to one that differs only by its casing.
    /// </summary>
    /// <param name="name">The column name.</param>
    /// <exception cref="IndexOutOfRangeException">There is no such column.</exception>
    public override int GetOrdinal(string name)
    {
        var ordinal = Array.IndexOf(props, name);
        if (ordinal < 0)
            ordinal = Array.FindIndex(props, x => string.Equals(x, name, StringComparison.OrdinalIgnoreCase));

        return ordinal >= 0 ? ordinal : throw new IndexOutOfRangeException(name);
    }

    public override DataTable GetSchemaTable()
    {
        throw new NotImplementedException();
    }

    public override string GetString(int i)
    {
        return (string)this[i];
    }

    public override object GetValue(int i)
    {
        return this[i];
    }

    public override int GetValues(object[] values)
    {
        throw new NotImplementedException();
    }

    public override bool IsDBNull(int i)
    {
        return this[i] == null || this[i] is DBNull;
    }

    public override bool NextResult()
    {
        return false;
    }

    public override bool Read()
    {
        if (index < values.Length)
            index++;

        return index < values.Length;
    }

    public override IEnumerator GetEnumerator()
    {
        return values.GetEnumerator();
    }

    /// <summary>
    /// Gets the column names of a SELECT statement, in the order of its columns. A column without a name, e.g. COUNT(*),
    /// has an empty one, so the ones after it keep their positions. The columns of a star are not known, so it is skipped.
    /// </summary>
    /// <param name="commandText">The command text.</param>
    public static IEnumerable<string> ParseSelectFieldAliases(string commandText)
    {
        var result = new List<string>();

        if (string.IsNullOrEmpty(commandText))
            return result;

        var statements = TSQL.TSQLStatementReader.ParseStatements(commandText);
        if (statements.Count == 0)
            return result;

        if (statements[0] is not TSQLSelectStatement statement ||
            statement.Select == null)
            return result;

        var tokens = statement.Select.Tokens;
        var index = 0;
        while (index < tokens.Count && tokens[index].Type == TSQLTokenType.Keyword &&
            tokens[index].Text.ToUpperInvariant() is "SELECT" or "DISTINCT" or "ALL" or "TOP")
            index++;

        while (index < tokens.Count)
        {
            // the tokens of a column, up to the next comma that is not in parentheses
            var column = new List<TSQLToken>();
            var depth = 0;
            for (; index < tokens.Count; index++)
            {
                var token = tokens[index];
                if (token.Type is TSQLTokenType.SingleLineComment or TSQLTokenType.MultilineComment or TSQLTokenType.Whitespace)
                    continue;

                if (token.Type == TSQLTokenType.Character)
                {
                    if (token.Text == "(")
                        depth++;
                    else if (token.Text == ")")
                        depth--;
                    else if (token.Text == "," && depth == 0)
                    {
                        index++;
                        break;
                    }
                }

                column.Add(token);
            }

            if (column.Count > 0 && GetSelectColumnName(column) is { } name)
                result.Add(name);
        }

        return result;
    }

    /// <summary>Gets the name of a column of a SELECT, an empty one if it has none, or null for a star.</summary>
    private static string GetSelectColumnName(List<TSQLToken> column)
    {
        var last = column[^1];
        var previous = column.Count > 1 ? column[^2] : null;

        if (last.Text == "*")
            return null;

        if (string.Equals(previous?.Text, "AS", StringComparison.OrdinalIgnoreCase))
            return SqlSyntax.Unquote(last.Text.Trim('\''));

        // the field in T0.Name or dbo.T0.Name, but not the end of an expression like T0.A + T0.B
        if (previous?.Text == ".")
        {
            var start = column.Count - 1;
            while (start >= 2 && column[start - 1].Text == ".")
                start -= 2;
            return start <= 0 ? SqlSyntax.Unquote(last.Text) : "";
        }

        // a field without a table alias, or an alias without the AS, but not the end of an expression like A + B
        if (last.Type == TSQLTokenType.Identifier && previous?.Type != TSQLTokenType.Operator)
            return SqlSyntax.Unquote(last.Text);

        return "";
    }
}