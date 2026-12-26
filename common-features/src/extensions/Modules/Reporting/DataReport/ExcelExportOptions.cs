namespace Serenity.Reporting;

/// <summary>
/// Options of the Excel files of <see cref="DataReportExcelRenderer"/>, read from the "ExcelExport" section of the settings.
/// </summary>
[DefaultSectionKey(SectionKey)]
public class ExcelExportOptions
{
    /// <summary>
    /// The default section key in appsettings.json
    /// </summary>
    public const string SectionKey = "ExcelExport";

    /// <summary>
    /// Whether the UTC dates, e.g. the ones of a field with <see cref="DateTimeKindAttribute"/>, are written in a local time
    /// zone, as the grids show them. Defaults to true. When false, they are written in UTC.
    /// </summary>
    public bool ConvertUtcDates { get; set; } = true;

    /// <summary>
    /// The time zone of the converted dates, e.g. "Europe/Istanbul", when the one of the user is not known, or null for the
    /// one of the server.
    /// </summary>
    public string? TimeZone { get; set; }

    /// <summary>
    /// How many large files can be written at once, as they need a lot of memory. The others wait. Defaults to 4. Zero or
    /// less is no limit.
    /// </summary>
    public int MaxParallelLargeExports { get; set; } = 4;

    /// <summary>
    /// The number of cells, i.e. rows multiplied by columns, from which a file is a large one. Defaults to 200,000.
    /// </summary>
    public int LargeExportCells { get; set; } = 200_000;

    /// <summary>
    /// How many seconds a large file waits for the others, before the user is asked to try again. Defaults to 60.
    /// </summary>
    public int LargeExportWaitSeconds { get; set; } = 60;
}
