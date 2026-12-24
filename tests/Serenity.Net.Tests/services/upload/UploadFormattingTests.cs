using System.Globalization;

namespace Serenity.Web;

public class UploadFormattingTests
{
    [Theory]
    [InlineData("en-US")]
    [InlineData("fa-IR")]
    [InlineData("th-TH")]
    [InlineData("ar-SA")]
    public void The_Date_In_A_File_Name_Does_Not_Depend_On_The_Culture(string culture)
    {
        var previous = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = new CultureInfo(culture);

            var before = DateTime.Now.AddSeconds(-1);
            var name = UploadFormatting.FormatFilename(new() { EntityId = 12345, OriginalName = "a.png", Format = "X/{1:00000}/{0}_{3}" });

            Assert.StartsWith("X/00012/12345_", name);
            Assert.EndsWith(".png", name);
            var date = DateTime.ParseExact(name["X/00012/12345_".Length..^4], "yyyyMMddHHmmss", CultureInfo.InvariantCulture);
            Assert.InRange(date, before, DateTime.Now);
        }
        finally
        {
            CultureInfo.CurrentCulture = previous;
        }
    }

    [Theory]
    [InlineData(0, "0.00 KB")]
    [InlineData(1024, "1.00 KB")]
    [InlineData(1023 * 1024, "1023.00 KB")]
    [InlineData(1024 * 1024, "1.00 MB")]
    [InlineData(1536 * 1024, "1.50 MB")]
    [InlineData(10 * 1024 * 1024, "10.00 MB")]
    public void FileSizeDisplay_Uses_1024_For_Megabytes(int bytes, string expected)
    {
        Assert.Equal(expected, UploadFormatting.FileSizeDisplay(bytes));
    }

    [Fact]
    public void FormatFilename_Leaves_Out_Spaces_Before_The_Original_Name()
    {
        Assert.Equal("Docs/my file.jpg", UploadFormatting.FormatFilename(new() { Format = "Docs/{4}", OriginalName = " my file.jpg", EntityId = 1 }));
    }
}
