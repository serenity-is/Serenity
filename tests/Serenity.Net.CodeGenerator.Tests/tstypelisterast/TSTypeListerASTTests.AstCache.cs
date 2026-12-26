using System.Collections.Concurrent;
using Serenity.CodeGeneration;

namespace Serenity.CodeGenerator;

public partial class TSTypeListerASTTests
{
    private static List<ExternalType> ListWithCache(MockFileSystem fileSystem, string projectDir,
        ConcurrentDictionary<string, object> astCache)
    {
        return new TSTypeLister(fileSystem, fileSystem.Combine(projectDir, "tsconfig.json"), astCache).List();
    }

    private static MockFileSystem CreateCacheProject(string projectDir, params (string path, string text)[] files)
    {
        var fileSystem = new MockFileSystem();
        foreach (var (path, text) in files.Append(("tsconfig.json",
            """{ "compilerOptions": { "module": "ESNext" }, "include": ["Modules/**/*"] }""")))
        {
            var target = fileSystem.Combine(projectDir, path);
            fileSystem.Directory.CreateDirectory(fileSystem.GetDirectoryName(target));
            fileSystem.File.WriteAllText(target, text);
        }
        return fileSystem;
    }

    [Fact]
    public void Files_With_The_Same_Text_Use_Their_Own_Folder()
    {
        const string index = """export * from "./Dlg"; export class Base {}""";
        var fileSystem = CreateCacheProject("/app",
            ("Modules/A/index.ts", index), ("Modules/A/Dlg.ts", "export class DlgA {}"),
            ("Modules/B/index.ts", index), ("Modules/B/Dlg.ts", "export class DlgB {}"));

        var types = ListWithCache(fileSystem, "/app", new());

        Assert.Contains(types, x => x.Module?.EndsWith("Modules/A/", StringComparison.Ordinal) == true && x.Name == "DlgA");
        Assert.Contains(types, x => x.Module?.EndsWith("Modules/B/", StringComparison.Ordinal) == true && x.Name == "DlgB");
        Assert.Equal(2, types.Count(x => x.Name == "Base"));
        Assert.Equal(ListWithCache(fileSystem, "/app", null).Select(x => x.Module + ":" + x.Name),
            types.Select(x => x.Module + ":" + x.Name));
    }

    [Fact]
    public void Cache_Has_The_Last_Version_Of_A_File()
    {
        var fileSystem = CreateCacheProject("/app", ("Modules/A.ts", "export class A1 {}"));
        var cache = new ConcurrentDictionary<string, object>();

        Assert.Equal("A1", Assert.Single(ListWithCache(fileSystem, "/app", cache)).Name);
        var parsed = Assert.Single(cache).Value;

        ListWithCache(fileSystem, "/app", cache);
        Assert.Same(parsed, Assert.Single(cache).Value);

        fileSystem.File.WriteAllText("/app/Modules/A.ts", "export class A2 {}");
        Assert.Equal("A2", Assert.Single(ListWithCache(fileSystem, "/app", cache)).Name);
        Assert.Single(cache);
    }

    [Theory]
    [InlineData("\"X.Dlg\"")]
    [InlineData("`X.Dlg`")]
    [InlineData("(\"X.Dlg\")")]
    [InlineData("\"X.Dlg\" as const")]
    [InlineData("\"X.Dlg\" satisfies string")]
    [InlineData("<any>\"X.Dlg\"")]
    public void Type_Name_Can_Be_Written_In_Several_Ways(string name)
    {
        var fileSystem = CreateCacheProject("/app", ("Modules/A.ts", $$"""
            const typeName = {{name}};
            export class A { static [Symbol.typeInfo] = this.registerClass(typeName); }
            export class B { static [Symbol.typeInfo] = this.registerClass({{name}}); }
            """));

        var types = ListWithCache(fileSystem, "/app", new());

        foreach (var type in new[] { "A", "B" })
            Assert.Equal("X.Dlg", Assert.Single(Assert.Single(types, x => x.Name == type).Fields).Value);
    }
}
