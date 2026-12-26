using ClosedXML.Excel;
using System.Threading;

namespace Serenity.Reporting;

public class DataReportExcelRendererOptionsTests
{
    private static readonly DateTime Utc = new(2026, 12, 5, 21, 30, 0, DateTimeKind.Utc);

    private static DateTime Render(ExcelExportOptions options, TimeZoneInfo? userTimeZone = null)
    {
        var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        if (userTimeZone != null)
            accessor.HttpContext.Items[DataReportExcelRenderer.TimeZoneItemKey] = userTimeZone;

        var bytes = new DataReportExcelRenderer(Options.Create(options), accessor).Render(CreateReport(1));
        using var workbook = new XLWorkbook(new System.IO.MemoryStream(bytes));
        return workbook.Worksheet(1).Cell(2, 1).GetDateTime();
    }

    private static TabularDataReport CreateReport(int rows) => new(Enumerable.Range(0, rows)
        .Select(_ => new Dictionary<string, object> { ["Value"] = Utc }).ToList(), [new ReportColumn { Name = "Value", Title = "Value" }]);

    [Fact]
    public void Uses_The_Time_Zone_Of_The_User_Then_Of_The_Options_Then_Of_The_Server()
    {
        var options = new ExcelExportOptions { TimeZone = "Asia/Tokyo" };
        Assert.Equal(new DateTime(2026, 12, 6, 0, 30, 0), Render(options, TimeZoneInfo.FindSystemTimeZoneById("Europe/Istanbul")));
        Assert.Equal(new DateTime(2026, 12, 6, 6, 30, 0), Render(options));
        Assert.Equal(TimeZoneInfo.ConvertTimeFromUtc(Utc, TimeZoneInfo.Local), Render(new()));
    }

    [Fact]
    public void Keeps_Utc_When_Turned_Off()
    {
        Assert.Equal(DateTime.SpecifyKind(Utc, DateTimeKind.Unspecified), Render(new ExcelExportOptions { ConvertUtcDates = false, TimeZone = "Asia/Tokyo" },
            TimeZoneInfo.FindSystemTimeZoneById("Europe/Istanbul")));
    }

    private class BlockingRow(ManualResetEventSlim started, ManualResetEventSlim release)
    {
        public string Value
        {
            get
            {
                started.Set();
                release.Wait(TestContext.Current.CancellationToken);
                return "x";
            }
        }
    }

    [Fact]
    public async Task Limits_The_Large_Exports_At_Once()
    {
        using var started = new ManualResetEventSlim();
        using var release = new ManualResetEventSlim();
        var renderer = new DataReportExcelRenderer(Options.Create(new ExcelExportOptions { MaxParallelLargeExports = 1, LargeExportCells = 2, LargeExportWaitSeconds = 0 }));
        var row = new BlockingRow(started, release);
        var first = Task.Run(() => renderer.Render(new TabularDataReport(new List<object> { row, row },
            [new ReportColumn { Name = "Value", Title = "Value" }])), TestContext.Current.CancellationToken);
        started.Wait(TestContext.Current.CancellationToken);

        try
        {
            Assert.Equal("TooManyExports", Assert.Throws<ValidationError>(() => renderer.Render(CreateReport(2))).ErrorCode);
            // a small one doesn't wait
            Assert.NotEmpty(renderer.Render(CreateReport(1)));
        }
        finally
        {
            release.Set();
        }

        Assert.NotEmpty(await first);
        Assert.NotEmpty(renderer.Render(CreateReport(2)));
    }
}
