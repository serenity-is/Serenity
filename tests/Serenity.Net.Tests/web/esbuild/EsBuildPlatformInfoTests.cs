namespace Serenity.Web.EsBuild;

public class EsBuildPlatformInfoTests
{
    [Fact]
    public void Platform_Returns_Known_Value()
    {
        var platform = new EsBuildPlatformInfo().Platform;

        if (OperatingSystem.IsWindows())
            Assert.Equal("win32", platform);
        else if (OperatingSystem.IsMacOS())
            Assert.Equal("darwin", platform);
        else
            Assert.Equal("linux", platform);
    }

    [Fact]
    public void Architecture_Returns_Known_Value()
    {
        var architecture = new EsBuildPlatformInfo().Architecture;

        Assert.Contains(architecture, new[] { "x64", "x86", "arm64" });
    }

    [Theory]
    [InlineData(true, false, "win32")]
    [InlineData(false, true, "darwin")]
    [InlineData(false, false, "linux")]
    public void Platform_Is_The_One_In_The_Package_Name(bool isWindows, bool isMacOS, string expected)
    {
        Assert.Equal(expected, EsBuildPlatformInfo.GetPlatform(isWindows, isMacOS));
    }
}
