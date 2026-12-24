using FastMember;
using System.Collections;
using System.IO;

namespace Serenity.Reporting;

/// <summary>
/// Default implementation of <see cref="ICsvExporter"/>.
/// </summary>
public class CsvExporter : ICsvExporter
{
    /// <inheritdoc/>
    public byte[] Export(IEnumerable data, IEnumerable<ReportColumn> columns, CsvExportOptions? options = null)
    {
        ArgumentNullException.ThrowIfNull(data);
        ArgumentNullException.ThrowIfNull(columns);
        options ??= new();

        var columnList = columns.ToList();
        var separator = string.IsNullOrEmpty(options.Separator) ? "," : options.Separator;
        var sb = new StringBuilder();

        void AppendLine(IEnumerable<string> values)
        {
            var first = true;
            foreach (var value in values)
            {
                if (!first)
                    sb.Append(separator);
                first = false;
                sb.Append(Quote(value, separator));
            }
            sb.Append("\r\n");
        }

        if (options.IncludeHeader)
            AppendLine(columnList.Select(x => FormatValue(x.Title ?? x.Name ?? "", options.EscapeFormulas, separator)));

        Field?[]? fields = null;
        TypeAccessor? accessor = null;
        Type? accessorType = null;
        var values = new string[columnList.Count];
        foreach (var item in data)
        {
            if (item is IRow row && fields == null)
                fields = [.. columnList.Select(x => string.IsNullOrEmpty(x.Name) ? null : row.FindFieldByPropertyOrFieldName(x.Name))];

            for (var c = 0; c < columnList.Count; c++)
            {
                var column = columnList[c];
                object? value = GetValue(item, column.Name, fields?[c], ref accessor, ref accessorType);
                if (column.Decorator is { } decorator)
                {
                    decorator.Item = item;
                    decorator.Name = column.Name;
                    decorator.Value = value;
                    decorator.Format = null;
                    decorator.Background = null;
                    decorator.Foreground = null;
                    decorator.Decorate();
                    value = decorator.Value;
                }

                values[c] = FormatValue(value, options.EscapeFormulas, separator);
            }

            AppendLine(values);
        }

        var encoding = new UTF8Encoding(encoderShouldEmitUTF8Identifier: options.ByteOrderMark);
        using var ms = new MemoryStream();
        var preamble = encoding.GetPreamble();
        ms.Write(preamble, 0, preamble.Length);
        var bytes = encoding.GetBytes(sb.ToString());
        ms.Write(bytes, 0, bytes.Length);
        return ms.ToArray();
    }

    private static object? GetValue(object? item, string? name, Field? field, ref TypeAccessor? accessor, ref Type? accessorType)
    {
        if (item is null || string.IsNullOrEmpty(name))
            return null;

        if (item is IRow row)
            return field?.AsObject(row);

        if (item is IDictionary<string, object?> dictionary)
            return dictionary.TryGetValue(name, out var value) ? value : null;

        if (item is IDictionary legacy)
            return legacy.Contains(name) ? legacy[name] : null;

        if (accessorType != item.GetType())
        {
            accessorType = item.GetType();
            accessor = TypeAccessor.Create(accessorType);
        }

        try
        {
            return accessor![item, name];
        }
        catch (ArgumentOutOfRangeException)
        {
            // not a member of the object
            return null;
        }
    }

    /// <summary>
    /// Whether a spreadsheet could run the text as a formula: it starts with one of <c>= + - @</c>, also in their full-width
    /// form, a tab or a carriage return, after any spaces, as some programs skip them.
    /// </summary>
    /// <param name="text">The text.</param>
    public static bool IsFormula(string? text)
    {
        if (string.IsNullOrEmpty(text))
            return false;
        var i = 0;
        while (i < text.Length && char.IsWhiteSpace(text[i]) && text[i] is not ('\t' or '\r'))
            i++;
        return i < text.Length && (text[i] is '\t' or '\r' || StartsFormula(text[i]));
    }

    private static bool StartsFormula(char c) => c is '=' or '+' or '-' or '@' or '\uFF1D' or '\uFF0B' or '\uFF0D' or '\uFF20';

    /// <summary>
    /// Puts a ' before a text that a spreadsheet would run as a formula, see <see cref="IsFormula"/>, and also after each
    /// semicolon, tab and line break in it that such a text follows: a program that expects another separator than the one
    /// of the file, e.g. Excel in many European languages, starts a new cell there. As lists and phone numbers can have a -
    /// or + there, these two are only escaped when the line goes on like a formula that could do something, with one of
    /// <c>( | !</c>.
    /// </summary>
    /// <param name="text">The text.</param>
    /// <param name="separator">The separator of the file, a comma by default. With another one, the text after a comma is
    /// escaped as well.</param>
    /// <returns>The text, not quoted.</returns>
    public static string EscapeFormula(string text, string? separator = null)
    {
        ArgumentNullException.ThrowIfNull(text);

        var commaStarts = !string.IsNullOrEmpty(separator) && separator != ",";
        var sb = new StringBuilder(text.Length + 2);
        if (IsFormula(text))
            sb.Append('\'');

        var atStart = false;
        var lineEnd = -1;
        var lastActive = -1; // in the current line
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (atStart && StartsFormula(c))
            {
                if (i > lineEnd)
                {
                    lineEnd = text.IndexOfAny(['\r', '\n'], i);
                    if (lineEnd < 0)
                        lineEnd = text.Length;
                    lastActive = i + text.AsSpan(i, lineEnd - i).LastIndexOfAny('(', '|', '!');
                }

                if (c is not ('+' or '-' or '\uFF0B' or '\uFF0D') || lastActive > i)
                    sb.Append('\'');
            }

            atStart = c is ';' or '\t' or '\r' or '\n' || (c == ',' && commaStarts) ||
                (atStart && (c == '"' || char.IsWhiteSpace(c)));
            sb.Append(c);
        }

        return sb.ToString();
    }

    /// <summary>
    /// Formats a value for CSV in a way that does not depend on a culture.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <param name="escapeFormulas">Whether to put a ' before a text that a spreadsheet would run as a formula, see
    /// <see cref="EscapeFormula"/>.</param>
    /// <returns>The text of the value, not quoted.</returns>
    public static string FormatValue(object? value, bool escapeFormulas = true) => FormatValue(value, escapeFormulas, null);

    private static string FormatValue(object? value, bool escapeFormulas, string? separator)
    {
        switch (value)
        {
            case null:
            case DBNull:
                return "";

            case string text:
                return escapeFormulas ? EscapeFormula(text, separator) : text;

            case DateTime dateTime:
                if (dateTime.Kind == DateTimeKind.Unspecified && dateTime.TimeOfDay == TimeSpan.Zero)
                    return dateTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                var format = dateTime.Millisecond != 0 ? "yyyy-MM-ddTHH:mm:ss.fff" : "yyyy-MM-ddTHH:mm:ss";
                return dateTime.ToString(format, CultureInfo.InvariantCulture) + (dateTime.Kind == DateTimeKind.Utc ? "Z" : "");

            case DateTimeOffset offset:
                return offset.ToString("yyyy-MM-ddTHH:mm:sszzz", CultureInfo.InvariantCulture);

            case DateOnly date:
                return date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

            case TimeOnly time:
                return time.ToString("HH:mm:ss", CultureInfo.InvariantCulture);

            case TimeSpan span:
                return span.ToString("c", CultureInfo.InvariantCulture);

            case bool boolean:
                return boolean ? "true" : "false";

            case byte[] bytes:
                return Convert.ToBase64String(bytes);

            case Enum:
                return value.ToString() ?? "";

            // a decimal keeps the scale of its column, e.g. 10.5300 for 10.53, which is left out
            case decimal number:
                return number.ToString("0.############################", CultureInfo.InvariantCulture);

            case sbyte or byte or short or ushort or int or uint or long or ulong or float or double or Half or Int128 or UInt128 or
                System.Numerics.BigInteger:
                return ((IFormattable)value).ToString(null, CultureInfo.InvariantCulture);

            // not a number, so its text can be anything
            case IFormattable formattable:
                return FormatValue(formattable.ToString(null, CultureInfo.InvariantCulture), escapeFormulas, separator);

            default:
                return FormatValue(value.ToString(), escapeFormulas, separator);
        }
    }

    private static string Quote(string value, string separator)
    {
        if (value.Length == 0)
            return value;

        if (value.Contains('"', StringComparison.Ordinal) ||
            value.Contains(separator, StringComparison.Ordinal) ||
            value.Contains('\r', StringComparison.Ordinal) ||
            value.Contains('\n', StringComparison.Ordinal) ||
            char.IsWhiteSpace(value[0]) || char.IsWhiteSpace(value[^1]))
            return "\"" + value.Replace("\"", "\"\"", StringComparison.Ordinal) + "\"";

        return value;
    }
}
