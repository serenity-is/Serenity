using System.IO;
using ICSharpCode.Decompiler;

namespace Serenity.CodeGenerator;

public class DotNetCorePathFinderTests
{
    [Fact]
    public void Assembly_Without_A_Deps_File_Can_Be_Read()
    {
        var dir = Path.Combine(Path.GetTempPath(), "sergen-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try
        {
            var source = typeof(DotNetCorePathFinderTests).Assembly.Location;
            var copy = Path.Combine(dir, Path.GetFileName(source));
            File.Copy(source, copy);

            using var module = UniversalAssemblyResolver.LoadMainModule(copy, throwOnError: false, inMemory: true);

            Assert.NotNull(module.AssemblyResolver.Resolve(module.AssemblyReferences.First(x => x.Name == "System.Runtime")));
        }
        finally
        {
            Directory.Delete(dir, recursive: true);
        }
    }
}
