namespace Serenity.CodeGenerator;

public partial class ProjectFileInfoTests
{
    [Fact]
    public void Does_Not_Start_MSBuild_When_The_Build_Passes_All_Values()
    {
        var values = new Dictionary<string, string>
        {
            ["Configuration"] = "Debug",
            ["AssemblyName"] = "My.Web",
            ["ESMAssetBasePath"] = "",
            ["Nullable"] = "",
            ["OutDir"] = "bin/Debug/net10.0",
            ["RootNamespace"] = "My",
            ["TargetFramework"] = "net10.0",
            ["DotNetSergen"] = "dotnet sergen",
            ["SerenityWebVersion"] = "10.20.1",
            ["UsesSourceGenerators"] = "false",
            ["GlobalUsings"] = "System="
        };
        var started = 0;
        var info = Create(out _, getProperty: name => values.TryGetValue(name, out var value) ? value : null,
            executeMSBuild: _ => { started++; return msbuildJson; });

        Assert.Equal("My.Web", info.GetAssemblyName());
        Assert.Null(info.GetEsmAssetBasePath());
        Assert.Null(info.GetNullable());
        Assert.NotNull(info.GetOutDir());
        Assert.Equal("My", info.GetRootNamespace());
        Assert.Equal("net10.0", info.GetTargetFramework());
        Assert.Equal("dotnet sergen", info.GetDotNetSergen());
        Assert.Equal(new Version(10, 20, 1), info.GetSerenityWebVersion());
        Assert.False(info.UsesSourceGenerators());
        Assert.Single(info.GetGlobalUsings());
        Assert.Equal(0, started);

        // the project that references Serenity.Net.Web as a project, and uses Pro.Coder
        values["SerenityWebVersion"] = "";
        values["UsesSourceGenerators"] = "true";
        Assert.Null(info.GetSerenityWebVersion());
        Assert.True(info.UsesSourceGenerators());
        Assert.Equal(0, started);
    }
}
