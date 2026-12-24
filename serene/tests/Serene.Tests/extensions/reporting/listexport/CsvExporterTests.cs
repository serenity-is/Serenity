using System.Collections;
using System.Globalization;
using System.Text;

namespace Serenity.Reporting;

public class CsvExporterTests
{
    private enum Color { Red, Green }

    private class UpperDecorator : BaseCellDecorator
    {
        public override void Decorate()
        {
            Value = (Value as string)?.ToUpperInvariant();
        }
    }

    private static string Export(IEnumerable data, IEnumerable<ReportColumn> columns, CsvExportOptions? options = null)
    {
        return Encoding.UTF8.GetString(new CsvExporter().Export(data, columns, options));
    }

    [Fact]
    public void Escapes_A_Title_That_Looks_Like_A_Formula()
    {
        var text = Export(new[] { new { A = "x" } }, [new() { Name = "A", Title = "=HYPERLINK(\"x\")" }],
            new CsvExportOptions { ByteOrderMark = false });
        Assert.Equal("\"'=HYPERLINK(\"\"x\"\")\"\r\nx\r\n", text);
    }

    [Fact]
    public void Writes_The_Titles_And_The_Values_With_A_Byte_Order_Mark()
    {
        var bytes = new CsvExporter().Export(new ArrayList { new { Name = "A", Count = 1 } },
            [new() { Name = "Name", Title = "The name" }, new() { Name = "Count" }]);

        Assert.Equal([0xEF, 0xBB, 0xBF], bytes.Take(3));
        Assert.Equal("The name,Count\r\nA,1\r\n", Encoding.UTF8.GetString(bytes[3..]));
    }

    [Fact]
    public void Leaves_Out_The_Byte_Order_Mark_And_The_Titles_When_Asked()
    {
        var bytes = new CsvExporter().Export(new ArrayList { new { Name = "A" } }, [new() { Name = "Name" }],
            new CsvExportOptions { ByteOrderMark = false, IncludeHeader = false, Separator = ";" });

        Assert.Equal("A\r\n", Encoding.UTF8.GetString(bytes));
    }

    [Fact]
    public void FormatValue_Leaves_Out_The_Trailing_Zeros_Of_Decimals()
    {
        Assert.Equal("10.53", CsvExporter.FormatValue(10.5300m));
        Assert.Equal("136", CsvExporter.FormatValue(136.0000m));
        Assert.Equal("-0.0000001", CsvExporter.FormatValue(-0.0000001m));
    }

    [Theory]
    [InlineData(null, "")]
    [InlineData("text", "text")]
    [InlineData("=1+2", "'=1+2")]
    [InlineData("+1", "'+1")]
    [InlineData("-1", "'-1")]
    [InlineData("@SUM(A1)", "'@SUM(A1)")]
    [InlineData("  =1+1", "'  =1+1")]
    [InlineData("\u00a0=1+1", "'\u00a0=1+1")]
    [InlineData("\n=1+1", "'\n'=1+1")]
    [InlineData("\uFF1D1+1", "'\uFF1D1+1")] // full-width forms, which some programs read as the usual ones
    [InlineData("\uFF0B1", "'\uFF0B1")]
    [InlineData("\uFF0D1", "'\uFF0D1")]
    [InlineData("\uFF20SUM(A1)", "'\uFF20SUM(A1)")]
    [InlineData("a;=1+1;b", "a;'=1+1;b")] // a program that expects a semicolon starts a cell after it
    [InlineData("a; =1+1", "a; '=1+1")]
    [InlineData("a;\"=1+1\"", "a;\"'=1+1\"")]
    [InlineData("a\t@SUM(A1)", "a\t'@SUM(A1)")]
    [InlineData("a\r\n+SUM(A1)", "a\r\n'+SUM(A1)")]
    [InlineData("a\n-2+cmd|' /C calc'!A0", "a\n'-2+cmd|' /C calc'!A0")]
    [InlineData("a;\uFF0D1+Sheet2!A1", "a;'\uFF0D1+Sheet2!A1")]
    [InlineData("Shopping:\n- milk\n- bread", "Shopping:\n- milk\n- bread")] // a list, or a phone number, does nothing
    [InlineData("0212 555 00 00; +90 532 555 00 00", "0212 555 00 00; +90 532 555 00 00")]
    [InlineData("(a)\n- b\n-SUM(A1)", "(a)\n- b\n'-SUM(A1)")]
    [InlineData("x,=1+1", "x,=1+1")] // a comma is the separator of the file, so the value is quoted
    [InlineData("a;\uFF1D1+1", "a;'\uFF1D1+1")]
    [InlineData("a;b=1;c", "a;b=1;c")]
    [InlineData("a =1", "a =1")]
    [InlineData(-5, "-5")]
    [InlineData(true, "true")]
    [InlineData(-1.5, "-1.5")]
    public void Formats_Values_Without_A_Culture_And_Escapes_Formulas(object? value, string expected)
    {
        Assert.Equal(expected, CsvExporter.FormatValue(value));
    }

    [Fact]
    public void Formats_Dates_Numbers_And_Enums_Without_A_Culture()
    {
        var old = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = new CultureInfo("de-DE");
        try
        {
            Assert.Equal("1234.5", CsvExporter.FormatValue(1234.5m));
            Assert.Equal("2026-12-11", CsvExporter.FormatValue(new DateTime(2026, 12, 11)));
            Assert.Equal("2026-12-11T13:04:05", CsvExporter.FormatValue(new DateTime(2026, 12, 11, 13, 4, 5)));
            Assert.Equal("2026-12-11T13:04:05.250Z", CsvExporter.FormatValue(new DateTime(2026, 12, 11, 13, 4, 5, 250, DateTimeKind.Utc)));
            Assert.Equal("2026-12-11T13:04:05+03:00", CsvExporter.FormatValue(new DateTimeOffset(2026, 12, 11, 13, 4, 5, TimeSpan.FromHours(3))));
            Assert.Equal("Green", CsvExporter.FormatValue(Color.Green));
            FormattableString formula = $"=1+{2}";
            Assert.Equal("'=1+2", CsvExporter.FormatValue(formula));
        }
        finally
        {
            CultureInfo.CurrentCulture = old;
        }
    }

    [Fact]
    public void Escapes_After_A_Comma_When_It_Is_Not_The_Separator_Of_The_File()
    {
        var text = Export(new ArrayList { new { A = "x,=1+1", B = "1, -2" } }, [new() { Name = "A", Title = "t,@a" }, new() { Name = "B" }],
            new CsvExportOptions { ByteOrderMark = false, Separator = ";" });

        Assert.Equal("t,'@a;B\r\nx,'=1+1;1, -2\r\n", text);
    }

    [Fact]
    public void Leaves_A_Formula_As_It_Is_When_Asked()
    {
        Assert.Equal("=1", CsvExporter.FormatValue("=1", escapeFormulas: false));
    }

    [Fact]
    public void Quotes_Values_With_The_Separator_Quotes_Line_Breaks_Or_Spaces_Around()
    {
        var text = Export(new ArrayList
        {
            new { A = "a,b" },
            new { A = "say \"hi\"" },
            new { A = "two\nlines" },
            new { A = " padded" }
        }, [new() { Name = "A" }], new CsvExportOptions { IncludeHeader = false, ByteOrderMark = false });

        Assert.Equal("\"a,b\"\r\n\"say \"\"hi\"\"\"\r\n\"two\nlines\"\r\n\" padded\"\r\n", text);
    }

    [Fact]
    public void Reads_Dictionaries_And_Leaves_Missing_Members_Empty()
    {
        var text = Export(new ArrayList
        {
            new Dictionary<string, object?> { ["Name"] = "A" },
            new Hashtable { ["Name"] = "B" },
            new { Other = 1 }
        }, [new() { Name = "Name" }], new CsvExportOptions { IncludeHeader = false, ByteOrderMark = false });

        Assert.Equal("A\r\nB\r\n\r\n", text);
    }

    [Fact]
    public void Writes_The_Values_That_The_Decorators_Give()
    {
        var text = Export(new ArrayList { new { Name = "a" } }, [new() { Name = "Name", Decorator = new UpperDecorator() }],
            new CsvExportOptions { IncludeHeader = false, ByteOrderMark = false });

        Assert.Equal("A\r\n", text);
    }
}
