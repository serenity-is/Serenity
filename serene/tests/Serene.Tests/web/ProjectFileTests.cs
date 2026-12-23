using System.IO;
using System.Runtime.CompilerServices;
using System.Xml.Linq;

namespace Serene;

public class ProjectFileTests
{
    private static string SourceFolder([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;

    [Theory]
    [InlineData("appsettings*.machine.json")]
    [InlineData(@"App_Data\**")]
    public void Settings_And_Data_Of_The_Computer_Are_Not_Published(string pattern)
    {
        var path = Path.GetFullPath(Path.Combine(SourceFolder(), "..", "..", "..", "src", "Serene.Web", "Serene.Web.csproj"));
        Assert.SkipUnless(File.Exists(path), "The source of the template is not here.");

        Assert.Contains(XDocument.Load(path).Descendants("Content"), x =>
            ((string?)x.Attribute("Update") ?? "").Split(';').Contains(pattern) &&
            (string?)x.Attribute("CopyToPublishDirectory") == "Never");
    }
}
