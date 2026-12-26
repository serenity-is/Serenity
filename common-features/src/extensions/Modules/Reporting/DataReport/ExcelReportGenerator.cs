using ClosedXML.Excel;
using FastMember;
using System.Collections;
using System.IO;

namespace Serenity.Reporting;

/// <summary>
/// Helper for generating Excel packages from report columns and data.
/// </summary>
public static class ExcelReportGenerator
{
    /// <summary>
    /// Generates an Excel package as bytes from the specified columns and rows.
    /// </summary>
    /// <param name="columns">The report columns.</param>
    /// <param name="rows">The data rows.</param>
    /// <param name="sheetName">The worksheet name.</param>
    /// <param name="tableName">The table name.</param>
    /// <param name="tableStyle">The table theme.</param>
    /// <param name="startRow">The starting row.</param>
    /// <param name="startCol">The starting column.</param>
    /// <param name="autoFitRows">The number of rows to auto-fit.</param>
    /// <param name="utcTimeZone">The time zone to show UTC dates in, or null to write them as they are.</param>
    /// <returns>The generated Excel package bytes.</returns>
    public static byte[] GeneratePackageBytes(List<ReportColumn> columns, IList rows,
        string sheetName = "Page1", string tableName = "Table1", XLTableTheme? tableStyle = null,
        int startRow = 1, int startCol = 1, int autoFitRows = 250, TimeZoneInfo? utcTimeZone = null)
    {
        using var package = GeneratePackage(columns, rows, sheetName, tableName, tableStyle,
            startRow, startCol, autoFitRows, utcTimeZone);
        using var ms = new MemoryStream();
        package.SaveAs(ms);
        return ms.ToArray();
    }

    /// <summary>
    /// Generates an Excel workbook from the specified columns and rows.
    /// </summary>
    /// <param name="columns">The report columns.</param>
    /// <param name="rows">The data rows.</param>
    /// <param name="sheetName">The worksheet name.</param>
    /// <param name="tableName">The table name.</param>
    /// <param name="tableStyle">The table theme.</param>
    /// <param name="startRow">The starting row.</param>
    /// <param name="startCol">The starting column.</param>
    /// <param name="autoFitRows">The number of rows to auto-fit.</param>
    /// <param name="utcTimeZone">The time zone to show UTC dates in, or null to write them as they are.</param>
    /// <returns>The generated Excel workbook.</returns>
    public static XLWorkbook GeneratePackage(List<ReportColumn> columns, IList rows,
        string sheetName = "Page1", string tableName = "Table1", XLTableTheme? tableStyle = null,
        int startRow = 1, int startCol = 1, int autoFitRows = 250, TimeZoneInfo? utcTimeZone = null)
    {
        var workbook = new XLWorkbook();
        var worksheet = workbook.Worksheets.Add(sheetName);

        PopulateSheet(worksheet, columns, rows, tableName, tableStyle,
            startRow, startCol, autoFitRows, utcTimeZone);

        return workbook;
    }

    /// <summary>
    /// The longest text that a cell can have.
    /// </summary>
    private const int MaxTextLength = 32767;

    private static readonly DateTime MinDate = new(1900, 1, 1);

    /// <summary>
    /// Replaces a value that a cell can't have, as otherwise a single one would make the whole export fail. A text that
    /// is too long is cut, with an ellipsis at its end, and a number that is not finite is left empty. A date before 1900,
    /// which Excel doesn't have, is written as text. A UTC date is converted to the time zone, if there is one.
    /// </summary>
    private static object? FixCellValue(object? value, TimeZoneInfo? utcTimeZone)
    {
        switch (value)
        {
            case string s when s.Length > MaxTextLength:
                var length = MaxTextLength - 1;
                if (char.IsHighSurrogate(s[length - 1]))
                    length--;
                return string.Concat(s.AsSpan(0, length), "\u2026");

            case double d when !double.IsFinite(d):
            case float f when !float.IsFinite(f):
                return null;

            case DateTime date:
                if (date.Kind == DateTimeKind.Utc && utcTimeZone != null)
                    date = DateTime.SpecifyKind(TimeZoneInfo.ConvertTimeFromUtc(date, utcTimeZone), DateTimeKind.Unspecified);
                return date >= MinDate ? date :
                    date.ToString(date.TimeOfDay == TimeSpan.Zero ? "yyyy-MM-dd" : "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);

            case DateOnly day:
                return FixCellValue(day.ToDateTime(TimeOnly.MinValue), null);

            default:
                return value;
        }
    }

    /// <summary>
    /// Reads the values of the columns from the objects, whose types may be different.
    /// </summary>
    private sealed class ValueReader(List<ReportColumn> columns)
    {
        private readonly Dictionary<Type, Field?[]> fieldsByType = [];
        private readonly Dictionary<Type, (TypeAccessor Accessor, bool[] Invalid)> accessorsByType = [];

        public object? Get(object? obj, int index)
        {
            var name = columns[index].Name ?? "";
            switch (obj)
            {
                case null:
                    return null;

                case IRow row:
                    if (!fieldsByType.TryGetValue(obj.GetType(), out var fields))
                        fieldsByType[obj.GetType()] = fields = [.. columns.Select(x => row.FindFieldByPropertyOrFieldName(x.Name))];
                    return fields[index]?.AsObject(row);

                case IDictionary<string, object> dictionary:
                    return dictionary.TryGetValue(name, out var value) ? value : null;

                case IDictionary dictionary:
                    return dictionary.Contains(name) ? dictionary[name] : null;
            }

            if (!accessorsByType.TryGetValue(obj.GetType(), out var item))
                accessorsByType[obj.GetType()] = item = CreateAccessor(obj);

            return item.Invalid[index] ? null : item.Accessor[obj, name];
        }

        private (TypeAccessor, bool[]) CreateAccessor(object obj)
        {
            var accessor = TypeAccessor.Create(obj.GetType());
            var invalid = new bool[columns.Count];
            for (var c = 0; c < invalid.Length; c++)
            {
                try
                {
                    _ = accessor[obj, columns[c].Name];
                }
                catch
                {
                    invalid[c] = true;
                }
            }
            return (accessor, invalid);
        }
    }

    /// <summary>
    /// Populates the specified worksheet with the given columns and rows.
    /// </summary>
    /// <param name="worksheet">The worksheet to populate.</param>
    /// <param name="columns">The report columns.</param>
    /// <param name="rows">The data rows.</param>
    /// <param name="tableName">The table name.</param>
    /// <param name="tableStyle">The table theme.</param>
    /// <param name="startRow">The starting row.</param>
    /// <param name="startCol">The starting column.</param>
    /// <param name="autoFitRows">The number of rows to auto-fit.</param>
    /// <param name="utcTimeZone">The time zone to show UTC dates in, or null to write them as they are.</param>
    public static void PopulateSheet(IXLWorksheet worksheet, List<ReportColumn> columns, IList rows,
        string tableName = "Table1", XLTableTheme? tableStyle = null,
        int startRow = 1, int startCol = 1, int autoFitRows = 250, TimeZoneInfo? utcTimeZone = null)
    {
        ArgumentNullException.ThrowIfNull(columns);

        ArgumentNullException.ThrowIfNull(rows);

        var reader = new ValueReader(columns);
        var colCount = columns.Count;

        int endCol = startCol + colCount - 1;
        int endRow = rows.Count + startRow;

        var header = worksheet.Row(startRow);
        var columnNames = columns.Select(x => (x.Title ?? x.Name)).ToArray();
        if (!string.IsNullOrEmpty(tableName))
        {
            // ensure columns has unique names by adding spaces otherwise export fails
            var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            for (var i = 0; i < columnNames.Length; i++)
            {
                var x = 0;
                var name = columnNames[i];
                if (string.IsNullOrEmpty(name))
                    name = " ";
                string newName;
                do
                {
                    newName = x == 0 ? name : (name + new string(' ', x));
                    x++;
                }
                while (!used.Add(newName));
                columnNames[i] = newName;
            }
        }

        for (var i = 0; i < columnNames.Length; i++)
        {
            worksheet.Cell(startRow, startCol + i).Value = columnNames[i];
        }

        if (rows.Count > 0)
        {
            var dataRange = worksheet.Cell(startRow + 1, startCol);
            // the values are read as they are written, not to have all of them in memory twice
            dataRange.InsertData(rows.Cast<object?>().Select(obj =>
            {
                var data = new object[colCount];
                for (var c = 0; c < colCount; c++)
                    data[c] = FixCellValue(reader.Get(obj, c), utcTimeZone)!;
                return data;
            }));
        }

        if (!string.IsNullOrEmpty(tableName))
        {
            var tableRange = worksheet.Range(startRow, startCol, endRow, endCol);
            string newTableName;
            int x = 0;
            do
            {
                newTableName = x == 0 ? tableName : x == 1 ? (tableName + '_') : (tableName + '_' + x);
                x++;
            }
            while (worksheet.Workbook.Worksheets.Any(x => x.Tables.Any(t => string.Equals(newTableName, t.Name, StringComparison.OrdinalIgnoreCase))));
            try
            {
                var table = tableRange.CreateTable(newTableName);
                table.Theme = tableStyle ?? XLTableTheme.TableStyleMedium2;
            }
            catch
            {
                // ignore table creation errors for now
            }
        }

        for (var i = startCol; i <= endCol; i++)
        {
            var column = columns[i - startCol];
            var format = ExcelFormatConverter.Convert(column.Format, column.DataType ?? GetDataType(rows, reader, i - startCol));
            if (!string.IsNullOrEmpty(format))
                worksheet.Column(i).Style.NumberFormat.Format = format;
        }

        bool gdiErrors = false;
        try
        {
            if (autoFitRows > 0)
                worksheet.Columns(1, endCol).AdjustToContents(startRow: startRow, endRow: Math.Min(endRow, startRow + autoFitRows));
        }
        catch (TypeInitializationException)
        {
            gdiErrors = true;
        }

        for (var colNum = startCol; colNum <= endCol; colNum++)
        {
            var col = columns[colNum - startCol];
            var decorator = col.Decorator;
            if (decorator != null)
            {
                for (var rowNum = startRow + 1; rowNum <= endRow; rowNum++)
                {
                    var obj = rows[rowNum - startRow - 1];
                    decorator.Item = obj;
                    decorator.Name = col.Name;
                    decorator.Format = null;
                    decorator.Background = null;
                    decorator.Foreground = null;

                    if (obj is null)
                        continue;

                    var value = reader.Get(obj, colNum - startCol);
                    decorator.Value = value;
                    decorator.Decorate();

                    if (!string.IsNullOrEmpty(decorator.Background) ||
                        !string.IsNullOrEmpty(decorator.Foreground) ||
                        !Equals(decorator.Value, value) ||
                        decorator.Format != null)
                    {
                        var cell = worksheet.Cell(rowNum, colNum);

                        if (!gdiErrors)
                        {
                            if (!string.IsNullOrEmpty(decorator.Background))
                            {
                                cell.Style.Fill.PatternType = XLFillPatternValues.Solid;
                                cell.Style.Fill.SetBackgroundColor(
                                    XLColor.FromHtml(decorator.Background));
                            }

                            if (!string.IsNullOrEmpty(decorator.Foreground))
                                cell.Style.Font.SetFontColor(
                                    XLColor.FromHtml(decorator.Foreground));
                        }

                        if (decorator.Format != null)
                            cell.Style.NumberFormat.Format = ExcelFormatConverter.Convert(decorator.Format,
                                decorator.Value?.GetType() ?? col.DataType) ?? "";

                        if (!Equals(decorator.Value, value))
                            cell.SetValue(XLCellValue.FromObject(FixCellValue(decorator.Value, utcTimeZone)));
                    }
                }
            }
        }
    }

    private static Type? GetDataType(IList rows, ValueReader reader, int column)
    {
        return rows.Cast<object?>().Take(100).Select(x => reader.Get(x, column)).FirstOrDefault(x => x != null)?.GetType();
    }

    /// <summary>
    /// Converts the specified <see cref="XLCellValue"/> to its corresponding .NET object.
    /// </summary>
    /// <param name="value">The cell value to convert.</param>
    /// <returns>The converted object, or <c>null</c> for a blank cell.</returns>
    /// <exception cref="InvalidCastException">The cell value type is not supported.</exception>
    public static object? AsObject(this XLCellValue value)
    {
        return value.Type switch
        {
            XLDataType.Blank => null,
            XLDataType.Boolean => value.GetBoolean(),
            XLDataType.Number => value.GetNumber(),
            XLDataType.Text => value.GetText(),
            XLDataType.Error => value.GetError(),
            XLDataType.DateTime => value.GetDateTime(),
            XLDataType.TimeSpan => value.GetTimeSpan(),
            _ => throw new InvalidCastException()
        };
    }
}