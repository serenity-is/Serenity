using System.Globalization;

namespace Serenity.Reporting;

public class ExcelFormatConverterTests
{
    private static string? Convert(string culture, string? format, Type? type)
    {
        var old = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
        try
        {
            return ExcelFormatConverter.Convert(format, type);
        }
        finally
        {
            CultureInfo.CurrentCulture = old;
        }
    }

    [Theory]
    [InlineData("n2", "#,##0.00")]
    [InlineData("N0", "#,##0")]
    [InlineData("f1", "0.0")]
    [InlineData("p0", "#,##0%")]
    [InlineData("P2", "#,##0.00%")]
    [InlineData("d4", "0000")]
    [InlineData("e2", "0.00E+000")]
    [InlineData("n99", "#,##0.000000000000000000000000000000")]
    [InlineData("c2", "\"$\"#,##0.00")]
    [InlineData("g", null)]
    [InlineData("#,##0.00", "#,##0.00")]
    [InlineData("0%", "0%")]
    [InlineData(null, null)]
    public void Converts_The_Formats_Of_Numbers(string? format, string? expected)
    {
        Assert.Equal(expected, Convert("en-US", format, typeof(decimal?)));
        Assert.Equal(expected, Convert("en-US", format, typeof(int)));
    }

    [Fact]
    public void Places_The_Currency_Like_The_Culture()
    {
        Assert.Equal("\"\u20BA\"#,##0.00", Convert("tr-TR", "c2", typeof(decimal)));
        Assert.Equal("#,##0.00 \"\u20AC\"", Convert("de-DE", "C2", typeof(decimal)));
    }

    [Theory]
    [InlineData("D", "dddd, MMMM d, yyyy")]
    [InlineData("M", "MMMM d")]
    [InlineData("y", "MMMM yyyy")]
    [InlineData("s", "yyyy-MM-dd\"T\"HH:mm:ss")]
    [InlineData("u", "yyyy-MM-dd HH:mm:ss\"Z\"")]
    [InlineData("dd/MM/yyyy HH:mm", "dd/MM/yyyy HH:mm")]
    [InlineData("h:mm tt", "h:mm AM/PM")]
    [InlineData("HH:mm:ss.fff", "HH:mm:ss.000")]
    [InlineData("d 'of' MMMM", "d \"of\" MMMM")]
    [InlineData("[$-F800]dddd, mmmm dd, yyyy", "[$-F800]dddd, mmmm dd, yyyy")]
    [InlineData("[$-F400]h:mm:ss AM/PM", "[$-F400]h:mm:ss AM/PM")]
    [InlineData("[Red]yyyy-MM-ddTHH", "[Red]yyyy-MM-dd\"T\"HH")]
    [InlineData("yyyy-MM-dd\\THH:mm", "yyyy-MM-dd\\THH:mm")]
    [InlineData("HH\\hmm\\", "HH\\hmm")]
    [InlineData("[yyyy", "[yyyy")]
    [InlineData("yyyy-MM-ddTHH:mm:ss.fffZ", "yyyy-MM-dd\"T\"HH:mm:ss.000\"Z\"")]
    public void Converts_The_Formats_Of_Dates(string format, string expected)
    {
        Assert.Equal(expected, Convert("en-US", format, typeof(DateTime?)));
    }

    [Fact]
    public void Leaves_The_Format_Of_Other_Types()
    {
        Assert.Equal("n2", Convert("en-US", "n2", null));
        Assert.Equal("n2", Convert("en-US", "n2", typeof(string)));
        Assert.Equal("hh:mm:ss.000", Convert("en-US", "hh:mm:ss.fff", typeof(TimeSpan)));
    }
}
