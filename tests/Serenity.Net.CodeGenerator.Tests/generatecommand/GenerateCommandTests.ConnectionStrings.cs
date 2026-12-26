namespace Serenity.CodeGenerator;

public partial class GenerateCommandTests
{
    // the project is in /app, which is not the current directory
    private static ExitCodes GenerateWithAppSettings(MockGeneratorConsole console, string[]? assemblyList,
        params (string name, string content)[] files)
    {
        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, new GeneratorConfig { RootNamespace = "My", SaveGeneratedTables = false });
        foreach (var (name, content) in files)
            AddFile(fileSystem, projectDir + "/" + name, content);

        return CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Mod",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "*"], assemblyList: assemblyList).Run();
    }

    private static string AppSettings(string values) => "{ \"Data\": { \"Default\": { " + values + " } } }";

    [Fact]
    public void Generate_Reads_And_Merges_AppSettings_Of_The_Project_Folder()
    {
        using var db = new MemorySqliteDb("MyTable");
        var console = new MockGeneratorConsole();

        var result = GenerateWithAppSettings(console, null,
            ("appsettings.json", AppSettings("\"ConnectionString\": \"" + db.ConnectionString + "\"")),
            ("appsettings.machine.json", AppSettings("\"ProviderName\": \"Microsoft.Data.Sqlite\"")));

        Assert.Equal(ExitCodes.Success, result);
    }

    [Fact]
    public void Generate_Tells_When_The_Existing_Rows_Can_Not_Be_Read()
    {
        using var db = new MemorySqliteDb("MyTable");
        var console = new MockGeneratorConsole();

        var result = GenerateWithAppSettings(console, ["/app/bin/missing.dll"],
            ("appsettings.json", AppSettings("\"ConnectionString\": \"" + db.ConnectionString +
                "\", \"ProviderName\": \"Microsoft.Data.Sqlite\"")));

        Assert.Equal(ExitCodes.Success, result);
        Assert.Contains(console.WriteCalls, x =>
            x.message?.StartsWith("The existing rows of the project could not be read", StringComparison.Ordinal) == true);
    }
}
