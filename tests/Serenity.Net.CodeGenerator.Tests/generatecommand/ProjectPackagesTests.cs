using Microsoft.Data.Sqlite;
using System.IO;
using System.Reflection;
using System.Runtime.Loader;
using System.Text.Json.Nodes;

namespace Serenity.CodeGenerator;

public class ProjectPackagesTests : IDisposable
{
    private readonly string root = Path.Combine(Path.GetTempPath(), Path.GetRandomFileName());

    /// <inheritdoc/>
    public void Dispose()
    {
        GC.SuppressFinalize(this);
        if (Directory.Exists(root))
            Directory.Delete(root, recursive: true);
    }

    private string AddPackageFile(string folder, string package, string file)
    {
        var path = Path.GetFullPath(Path.Combine(root, folder, package, file));
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, "");
        return path;
    }

    private string WriteAssets(string targets, params string[] packages)
    {
        Directory.CreateDirectory(root);
        var path = Path.Combine(root, "project.assets.json");
        File.WriteAllText(path, new JsonObject
        {
            ["version"] = 3,
            ["targets"] = JsonNode.Parse(targets),
            ["libraries"] = new JsonObject(packages.Select(x => KeyValuePair.Create(x, (JsonNode?)new JsonObject
            {
                ["type"] = x.StartsWith("Project", StringComparison.Ordinal) ? "project" : "package",
                ["path"] = x.ToLowerInvariant()
            }))),
            ["packageFolders"] = new JsonObject
            {
                [Path.Combine(root, "first")] = new JsonObject(),
                [Path.Combine(root, "second")] = new JsonObject()
            }
        }.ToJsonString());
        return path;
    }

    [Fact]
    public void Load_Finds_AssembliesOfPackages()
    {
        var path = AddPackageFile("second", "some/1.0.0", "lib/net8.0/Some.dll");
        var assets = WriteAssets("""
            { "net10.0": {
                "Some/1.0.0": { "type": "package", "runtime": { "lib/net8.0/Some.dll": {} } },
                "Meta/1.0.0": { "type": "package", "runtime": { "lib/net8.0/_._": {} } },
                "Missing/1.0.0": { "type": "package", "runtime": { "lib/net8.0/Missing.dll": {} } },
                "Project/1.0.0": { "type": "project", "runtime": { "bin/placeholder/Project.dll": {} } } } }
            """, "Some/1.0.0", "Meta/1.0.0", "Missing/1.0.0", "Project/1.0.0");

        var packages = ProjectPackages.Load(assets);

        Assert.Equal(path, packages.FindAssembly("Some"));
        Assert.Equal(path, packages.FindAssembly("some"));
        Assert.Null(packages.FindAssembly("_"));
        Assert.Null(packages.FindAssembly("Missing"));
        Assert.Null(packages.FindAssembly("Project"));
    }

    [Theory]
    [InlineData("net8.0", "a/1.0.0")]
    [InlineData("net10.0", "a/2.0.0")]
    [InlineData("net9.0", "a/1.0.0")]
    [InlineData(null, "a/1.0.0")]
    public void Load_Uses_TargetFramework(string? targetFramework, string expected)
    {
        foreach (var version in new[] { "a/1.0.0", "a/2.0.0" })
            AddPackageFile("first", version, "lib/A.dll");
        var assets = WriteAssets("""
            { "net8.0/win-x64": {},
              "net8.0": { "A/1.0.0": { "type": "package", "runtime": { "lib/A.dll": {} } } },
              "net10.0": { "A/2.0.0": { "type": "package", "runtime": { "lib/A.dll": {} } } } }
            """, "A/1.0.0", "A/2.0.0");

        Assert.Equal(Path.GetFullPath(Path.Combine(root, "first", expected, "lib/A.dll")),
            ProjectPackages.Load(assets, targetFramework).FindAssembly("A"));
    }

    [Theory]
    [InlineData("win-x64,win,any", "runtimes/win/lib/A.dll", "runtimes/win-x64/native/nat.dll")]
    [InlineData("linux-x64,linux,unix-x64,unix,any", "runtimes/unix/lib/A.dll", "runtimes/linux-x64/native/libnat.so")]
    [InlineData("osx-arm64,osx,unix-arm64,unix,any", "runtimes/unix/lib/A.dll", "runtimes/osx-arm64/native/libnat.dylib")]
    [InlineData("other,any", "lib/A.dll", null)]
    public void Load_Uses_FilesOfPlatform(string runtimeIdentifiers, string assembly, string? native)
    {
        string[] files = ["lib/A.dll", "runtimes/win/lib/A.dll", "runtimes/unix/lib/A.dll", "runtimes/win-x64/native/nat.dll",
            "runtimes/linux-x64/native/libnat.so", "runtimes/osx-arm64/native/libnat.dylib"];
        foreach (var file in files)
            AddPackageFile("first", "a/1.0.0", file);
        var assets = WriteAssets("""
            { "net10.0": { "A/1.0.0": { "type": "package",
                "runtime": { "lib/A.dll": {} },
                "runtimeTargets": {
                    "runtimes/linux-x64/native/libnat.so": { "assetType": "native", "rid": "linux-x64" },
                    "runtimes/osx-arm64/native/libnat.dylib": { "assetType": "native", "rid": "osx-arm64" },
                    "runtimes/unix/lib/A.dll": { "assetType": "runtime", "rid": "unix" },
                    "runtimes/win-x64/native/nat.dll": { "assetType": "native", "rid": "win-x64" },
                    "runtimes/win/lib/A.dll": { "assetType": "runtime", "rid": "win" } } } } }
            """, "A/1.0.0");
        string? full(string? file) => file is null ? null : Path.GetFullPath(Path.Combine(root, "first", "a/1.0.0", file));

        var packages = ProjectPackages.Load(assets, "net10.0", runtimeIdentifiers.Split(','));

        Assert.Equal(full(assembly), packages.FindAssembly("A"));
        Assert.Equal(full(native), packages.FindNative("nat"));
        if (native is not null)
            Assert.Equal(full(native), packages.FindNative(Path.GetFileName(native)));
    }

    /// <summary>The assets file of this project, which references all of the providers</summary>
    internal static string? AssetsFile => typeof(ProjectPackagesTests).Assembly
        .GetCustomAttributes<AssemblyMetadataAttribute>().FirstOrDefault(x => x.Key == "ProjectAssetsFile")?.Value;

    [Theory]
    [InlineData("Microsoft.Data.Sqlite")]
    [InlineData("Npgsql")]
    [InlineData("FirebirdSql.Data.FirebirdClient")]
    [InlineData("MySql.Data.MySqlClient")]
    [InlineData("Oracle.ManagedDataAccess.Client")]
    public void TryLoad_Loads_ProviderOfPackages_IfNotBuilt(string providerName)
    {
        Assert.True(ProjectDbProviders.TryLoad(providerName, [], AssetsFile, null, out var factory, out var error), error);
        Assert.IsType<ProjectLoadContext>(AssemblyLoadContext.GetLoadContext(factory.GetType().Assembly));
        Assert.NotNull(factory.CreateConnection());
    }

    [Fact]
    public void TryLoad_Loads_ProviderOfPackages_IfNotInOutput()
    {
        Assert.True(ProjectDbProviders.TryLoad("Microsoft.Data.Sqlite", [ProjectDbProvidersTests.AssemblyWithoutProviders],
            AssetsFile, null, out var factory, out var error), error);
        Assert.NotSame(SqliteFactory.Instance, factory);

        using var connection = factory.CreateConnection()!;
        connection.ConnectionString = "Data Source=:memory:";
        connection.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT 5";
        Assert.Equal(5L, command.ExecuteScalar());
    }
}
