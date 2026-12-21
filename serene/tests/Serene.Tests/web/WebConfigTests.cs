using System.IO;
using System.Runtime.CompilerServices;

namespace Serene;

public class WebConfigTests
{
    private static string SourceFolder([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;

    [Fact]
    public void The_Web_Config_Does_Not_Set_The_Environment_As_It_Is_Published()
    {
        var path = Path.GetFullPath(Path.Combine(SourceFolder(), "..", "..", "..", "src", "Serene.Web", "web.config"));
        Assert.SkipUnless(File.Exists(path), "The source of the template is not here.");
        Assert.DoesNotContain("environmentVariable", File.ReadAllText(path), StringComparison.OrdinalIgnoreCase);
    }
}
