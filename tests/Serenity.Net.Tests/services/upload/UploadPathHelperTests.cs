namespace Serenity.Web;

public class UploadPathHelperTests
{
    [Fact]
    public void GetThumbnailName_ReturnsInput_ForNullOrEmpty()
    {
        Assert.Null(UploadPathHelper.GetThumbnailName(null));
        Assert.Equal("", UploadPathHelper.GetThumbnailName(""));
    }

    [Fact]
    public void GetThumbnailName_RemovesExtension_AndAddsSuffix()
    {
        Assert.Equal("file_t.jpg", UploadPathHelper.GetThumbnailName("file.jpg"));
        Assert.Equal("file_t.jpg", UploadPathHelper.GetThumbnailName("file.png"));
    }

    [Fact]
    public void GetThumbnailName_WithDimensions_AddsSizedSuffix()
    {
        Assert.Equal("file_t100x200.jpg", UploadPathHelper.GetThumbnailName("file.jpg", 100, 200));
    }

    [Fact]
    public void TryParseThumbSuffix_ReturnsFalse_ForInvalidInputs()
    {
        Assert.False(UploadPathHelper.TryParseThumbSuffix(null!, out _, out _, out _, out _));
        Assert.False(UploadPathHelper.TryParseThumbSuffix("", out _, out _, out _, out _));
        Assert.False(UploadPathHelper.TryParseThumbSuffix("file.png", out _, out _, out _, out _));
        Assert.False(UploadPathHelper.TryParseThumbSuffix("file.jpg", out _, out _, out _, out _));
        Assert.False(UploadPathHelper.TryParseThumbSuffix("file_tXxY.jpg", out _, out _, out _, out _));
        Assert.False(UploadPathHelper.TryParseThumbSuffix("file_t100xabc.jpg", out _, out _, out _, out _));
        Assert.False(UploadPathHelper.TryParseThumbSuffix("file_tabcx200.jpg", out _, out _, out _, out _));
        Assert.False(UploadPathHelper.TryParseThumbSuffix("file_t1x.jpg", out _, out _, out _, out _));
    }

    [Fact]
    public void TryParseThumbSuffix_ParsesBaseThumb()
    {
        Assert.True(UploadPathHelper.TryParseThumbSuffix("folder/file_t.jpg", out var baseName, out var suffix, out var width, out var height));
        Assert.Equal("folder/file", baseName);
        Assert.Equal("_t.jpg", suffix);
        Assert.Equal(-1, width);
        Assert.Equal(-1, height);
    }

    [Fact]
    public void TryParseThumbSuffix_ParsesSizedThumb()
    {
        Assert.True(UploadPathHelper.TryParseThumbSuffix("file_t100x200.jpg", out var baseName, out var suffix, out var width, out var height));
        Assert.Equal("file", baseName);
        Assert.Equal("_t100x200.jpg", suffix);
        Assert.Equal(100, width);
        Assert.Equal(200, height);
    }

    [Theory]
    [InlineData("a/file_t40x0.jpg", 40, 0)]
    [InlineData("a/file_t0x40.jpg", 0, 40)]
    public void TryParseThumbSuffix_Accepts_A_Zero_For_One_Of_The_Sizes(string path, int expectedWidth, int expectedHeight)
    {
        Assert.True(UploadPathHelper.TryParseThumbSuffix(path, out var baseName, out _, out var width, out var height));
        Assert.Equal("a/file", baseName);
        Assert.Equal(expectedWidth, width);
        Assert.Equal(expectedHeight, height);
        Assert.Equal(path, UploadPathHelper.GetThumbnailName("a/file.png", expectedWidth, expectedHeight));
    }

    [Theory]
    [InlineData("file_t0x0.jpg")]
    [InlineData("file_t-1x40.jpg")]
    [InlineData("file_t40x-1.jpg")]
    public void TryParseThumbSuffix_Refuses_Other_Sizes_Without_Pixels(string path)
    {
        Assert.False(UploadPathHelper.TryParseThumbSuffix(path, out _, out _, out _, out _));
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("", "")]
    [InlineData("a/b.txt", "a/b.txt")]
    [InlineData("a\\b c.txt", "a/b%20c.txt")]
    [InlineData("a/Agenda #3 100%.pdf", "a/Agenda%20%233%20100%25.pdf")]
    [InlineData("a/John's (1).jpg", "a/John%27s%20%281%29.jpg")]
    [InlineData("a/ş.jpg", "a/%C5%9F.jpg")]
    public void EncodePath_Encodes_The_Parts(string? path, string? expected)
    {
        Assert.Equal(expected, UploadPathHelper.EncodePath(path));
    }

    [Theory]
    [InlineData("folder/file.jpg", true)]
    [InlineData("folder\\file.jpg", true)]
    [InlineData("../file.jpg", false)]
    [InlineData("..\\file.jpg", false)]
    [InlineData("folder/file.jpg.", false)]
    [InlineData("folder//file.jpg", false)]
    [InlineData("folder/", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void IsSecureFileName_TellsWhetherThePathPassesTheCheck(string? path, bool expected)
    {
        Assert.Equal(expected, UploadPathHelper.IsSecureFileName(path));
    }

    [Fact]
    public void CheckFileNameSecurity_AcceptsRelativeFile()
    {
        UploadPathHelper.CheckFileNameSecurity("folder/file.jpg");
    }

    [Theory]
    [InlineData("../file.jpg")]
    [InlineData("folder/../file.jpg")]
    public void CheckFileNameSecurity_Throws_ForUnsafePath(string path)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => UploadPathHelper.CheckFileNameSecurity(path));
    }

    [Fact]
    public void FindAvailableName_Throws_ForNulls()
    {
        Assert.Throws<ArgumentNullException>(() => UploadPathHelper.FindAvailableName(null!, _ => false));
        Assert.Throws<ArgumentNullException>(() => UploadPathHelper.FindAvailableName("a.jpg", null!));
    }

    [Fact]
    public void FindAvailableName_ReturnsSameName_WhenNotExists()
    {
        Assert.Equal("a.jpg", UploadPathHelper.FindAvailableName("a.jpg", _ => false));
    }

    [Fact]
    public void FindAvailableName_AppendsCounter_WhenExists()
    {
        var tries = 0;
        var result = UploadPathHelper.FindAvailableName("a.jpg", _ => tries++ < 2);
        Assert.Equal("a (2).jpg", result);
    }

    [Fact]
    public void IsTemporaryFile_ChecksPrefix()
    {
        Assert.True(UploadPathHelper.IsTemporaryFile("temporary/file.jpg"));
        Assert.False(UploadPathHelper.IsTemporaryFile("Temporary/file.jpg"));
        Assert.False(UploadPathHelper.IsTemporaryFile(null!));
        Assert.False(UploadPathHelper.IsTemporaryFile(""));
    }
}
