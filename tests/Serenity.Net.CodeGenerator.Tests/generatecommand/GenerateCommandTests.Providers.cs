namespace Serenity.CodeGenerator;

public partial class GenerateCommandTests
{
    private (ExitCodes result, MockGeneratorConsole console) RunWithProvider(string providerName,
        string[]? assemblyList, string? restoredAssetsFile = null)
    {
        var fileSystem = new MockFileSystem();
        var config = new GeneratorConfig { RootNamespace = "My", EndOfLine = "lf" };
        config.Connections!.Add(new GeneratorConfig.Connection
        {
            Key = DefaultConnectionAttribute.Key,
            ConnectionString = "Server=none",
            ProviderName = providerName
        });
        AddConfig(fileSystem, config);
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Some",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "*"],
            assemblyList: assemblyList, restoredAssetsFile: restoredAssetsFile);

        return (command.Run(), console);
    }

    [Fact]
    public void Generate_ReturnsDbProviderNotFound_IfProjectIsNotBuiltOrRestored()
    {
        var (result, console) = RunWithProvider("Npgsql", assemblyList: null);

        Assert.Equal(ExitCodes.DbProviderNotFound, result);
        Assert.Contains(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Error &&
            x.message?.Contains("reference to Npgsql ", StringComparison.Ordinal) == true);
    }

    [Fact]
    public void Generate_LoadsProvider_AfterRestore()
    {
        const string providerName = "FirebirdSql.Data.FirebirdClient";
        try
        {
            // the provider is found after the restore, but there is no such database
            Assert.ThrowsAny<Exception>(() => RunWithProvider(providerName, assemblyList: null,
                restoredAssetsFile: ProjectPackagesTests.AssetsFile));
            Assert.True(System.Data.Common.DbProviderFactories.TryGetFactory(providerName, out var factory));
            Assert.Equal("FirebirdClientFactory", factory.GetType().Name);
        }
        finally
        {
            System.Data.Common.DbProviderFactories.UnregisterFactory(providerName);
        }
    }

    [Fact]
    public void Generate_ReturnsDbProviderNotFound_IfProjectDoesNotReferenceProvider()
    {
        var (result, console) = RunWithProvider("Npgsql",
            assemblyList: [ProjectDbProvidersTests.AssemblyWithoutProviders]);

        Assert.Equal(ExitCodes.DbProviderNotFound, result);
        Assert.Contains(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Error &&
            x.message?.Contains("reference to Npgsql ", StringComparison.Ordinal) == true);
    }
}
