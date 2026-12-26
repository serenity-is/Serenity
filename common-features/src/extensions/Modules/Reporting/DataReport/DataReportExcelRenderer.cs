using Microsoft.AspNetCore.Http;
using System.Collections;

namespace Serenity.Reporting;

/// <summary>
/// Default implementation of <see cref="IDataReportExcelRenderer"/> that renders
/// a data report to an Excel package.
/// </summary>
/// <param name="options">The options.</param>
/// <param name="httpContextAccessor">Gives the time zone of the user, see <see cref="TimeZoneItemKey"/>.</param>
/// <param name="localizer">The text localizer.</param>
public class DataReportExcelRenderer(IOptions<ExcelExportOptions>? options = null,
    IHttpContextAccessor? httpContextAccessor = null, ITextLocalizer? localizer = null) : IDataReportExcelRenderer
{
    /// <summary>
    /// The key of the time zone of the user, a <see cref="TimeZoneInfo"/>, in the items of the HTTP context.
    /// </summary>
    public const string TimeZoneItemKey = "Serenity.ExcelExport.TimeZone";

    private readonly ExcelExportOptions options = options?.Value ?? new();
    private readonly SemaphoreSlim? largeExports = (options?.Value ?? new()).MaxParallelLargeExports is > 0 and var count ?
        new SemaphoreSlim(count) : null;

    /// <summary>
    /// Gets the time zone that UTC dates are written in, or null to write them in UTC.
    /// </summary>
    protected virtual TimeZoneInfo? GetTimeZone()
    {
        if (!options.ConvertUtcDates)
            return null;

        if (httpContextAccessor?.HttpContext?.Items[TimeZoneItemKey] is TimeZoneInfo userTimeZone)
            return userTimeZone;

        return string.IsNullOrWhiteSpace(options.TimeZone) ? TimeZoneInfo.Local :
            TimeZoneInfo.FindSystemTimeZoneById(options.TimeZone.Trim());
    }

    /// <summary>
    /// Renders the specified data report to Excel bytes.
    /// </summary>
    /// <param name="report">The data report.</param>
    /// <returns>The generated Excel file bytes.</returns>
    public byte[] Render(IDataOnlyReport report)
    {
        ArgumentNullException.ThrowIfNull(report);

        var columns = report.GetColumnList();

        var data = new List<object>();
        var input = report.GetData();
        var list = (input as IEnumerable) ?? new List<object> { input! };
        foreach (var item in list)
            data.Add(item);

        var timeZone = GetTimeZone();
        if (largeExports is null || (long)data.Count * columns.Count < options.LargeExportCells)
            return ExcelReportGenerator.GeneratePackageBytes(columns, data, utcTimeZone: timeZone);

        if (!largeExports.Wait(TimeSpan.FromSeconds(Math.Max(0, options.LargeExportWaitSeconds))))
            throw new ValidationError("TooManyExports", null, ListExportTexts.TooManyExports.ToString(localizer));

        try
        {
            return ExcelReportGenerator.GeneratePackageBytes(columns, data, utcTimeZone: timeZone);
        }
        finally
        {
            largeExports.Release();
        }
    }
}