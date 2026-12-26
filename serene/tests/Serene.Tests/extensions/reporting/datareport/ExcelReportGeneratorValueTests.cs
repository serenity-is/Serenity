using ClosedXML.Excel;
using System.Collections;

namespace Serenity.Reporting;

public class ExcelReportGeneratorValueTests
{
    private static readonly TimeZoneInfo Istanbul = TimeZoneInfo.FindSystemTimeZoneById("Europe/Istanbul");

    private class First { public object? Value { get; set; } }

    private class Second { public string? Other { get; set; } public object? Value { get; set; } }

    private class UtcRow : Row<UtcRow.RowFields>
    {
        [DateTimeKind(DateTimeKind.Utc)]
        public DateTime? Value { get => fields.Value[this]; set => fields.Value[this] = value; }

        public class RowFields : RowFieldsBase { public DateTimeField Value = null!; }
    }

    private static IXLWorksheet Write(IList rows, Type? type = null, string? format = null, TimeZoneInfo? zone = null,
        ICellDecorator? decorator = null)
    {
        var bytes = ExcelReportGenerator.GeneratePackageBytes(
            [new ReportColumn { Name = "Value", Title = "Value", DataType = type, Format = format, Decorator = decorator }], rows, utcTimeZone: zone);
        return new XLWorkbook(new System.IO.MemoryStream(bytes)).Worksheet(1);
    }

    [Fact]
    public void Writes_Utc_Dates_In_The_Time_Zone()
    {
        var utc = new DateTime(2026, 12, 5, 21, 30, 0, DateTimeKind.Utc);
        var rows = new List<object> { new UtcRow { Value = utc }, new First { Value = utc }, new First { Value = new DateTime(2026, 12, 5, 21, 30, 0) } };

        var sheet = Write(rows, zone: Istanbul);
        Assert.Equal(new DateTime(2026, 12, 6, 0, 30, 0), sheet.Cell(2, 1).GetDateTime());
        Assert.Equal(new DateTime(2026, 12, 6, 0, 30, 0), sheet.Cell(3, 1).GetDateTime());
        // not a UTC one
        Assert.Equal(new DateTime(2026, 12, 5, 21, 30, 0), sheet.Cell(4, 1).GetDateTime());

        Assert.Equal(new DateTime(2026, 12, 5, 21, 30, 0), Write(rows).Cell(2, 1).GetDateTime());
    }

    private class SameValueDecorator : BaseCellDecorator
    {
        public override void Decorate() => Background = "#ff0000";
    }

    [Fact]
    public void Keeps_The_Converted_Date_When_A_Decorator_Only_Sets_The_Color()
    {
        var sheet = Write(new List<object> { new First { Value = new DateTime(2026, 12, 5, 21, 30, 0, DateTimeKind.Utc) } },
            zone: Istanbul, decorator: new SameValueDecorator());
        Assert.Equal(new DateTime(2026, 12, 6, 0, 30, 0), sheet.Cell(2, 1).GetDateTime());
    }

    [Theory]
    [InlineData(1800, "1800-01-01")]
    [InlineData(1, "0001-01-01")]
    public void Writes_A_Date_Before_1900_As_Text(int year, string expected)
    {
        var sheet = Write(new List<object> { new First { Value = new DateTime(year, 1, 1) } }, typeof(DateTime), "dd/MM/yyyy");
        Assert.Equal(XLDataType.Text, sheet.Cell(2, 1).DataType);
        Assert.Equal(expected, sheet.Cell(2, 1).GetText());
    }

    [Fact]
    public void Reads_Objects_Of_Different_Types()
    {
        var sheet = Write(new List<object>
        {
            new First { Value = "a" }, new Second { Value = "b" }, new Dictionary<string, object> { ["Value"] = "c" }, new { Name = "none" }
        });
        Assert.Equal(["a", "b", "c", ""], Enumerable.Range(2, 4).Select(x => sheet.Cell(x, 1).GetString()));
    }

    [Theory]
    [InlineData(typeof(decimal))]
    [InlineData(null)]
    public void Shows_A_Number_With_A_Standard_Format(Type? type)
    {
        var sheet = Write(new List<object> { new First(), new First { Value = 1234.5m } }, type, "n2");
        Assert.Equal("#,##0.00", sheet.Cell(3, 1).Style.NumberFormat.Format);
    }
}
