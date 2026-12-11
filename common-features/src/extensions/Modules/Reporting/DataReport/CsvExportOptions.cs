namespace Serenity.Reporting;

/// <summary>
/// Options of a CSV export, see <see cref="ICsvExporter"/>.
/// </summary>
public class CsvExportOptions
{
    /// <summary>
    /// The separator of the values. Defaults to a comma.
    /// </summary>
    public string Separator { get; set; } = ",";

    /// <summary>
    /// Whether the first line has the titles of the columns. Defaults to true.
    /// </summary>
    public bool IncludeHeader { get; set; } = true;

    /// <summary>
    /// Whether texts that a spreadsheet would run as a formula, which start with =, +, -, @, a tab or a carriage
    /// return, get a ' before them, as a CSV of data that users typed could otherwise run their formulas when it
    /// is opened. Defaults to true.
    /// </summary>
    public bool EscapeFormulas { get; set; } = true;

    /// <summary>
    /// Whether the file starts with the byte order mark of UTF-8, which Excel needs to read a UTF-8 CSV as one.
    /// Defaults to true.
    /// </summary>
    public bool ByteOrderMark { get; set; } = true;
}
