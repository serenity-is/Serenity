namespace Serenity.CodeGenerator;

public partial class GenerateCommandTests
{
    private static GeneratorConfig SqliteConfig(string connectionString, bool saveGeneratedTables = true)
    {
        var config = new GeneratorConfig
        {
            RootNamespace = "My",
            EndOfLine = "lf",
            SaveGeneratedTables = saveGeneratedTables
        };
        config.Connections!.Add(new GeneratorConfig.Connection
        {
            Key = DefaultConnectionAttribute.Key,
            ConnectionString = connectionString,
            ProviderName = "Microsoft.Data.Sqlite",
            Dialect = "Sqlite"
        });
        return config;
    }

    [Fact]
    public void Generate_WithAllArguments_WritesEntityFiles()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        var config = SqliteConfig(db.ConnectionString);
        config.CustomTemplates = "Templates";
        AddConfig(fileSystem, config);
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Some.Module",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "*"]);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.WriteLine &&
            x.message == "Table Code Generation");
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.WriteLine &&
            x.message == Texts.GenerateWithoutOutput);

        var generated = fileSystem.GetFiles(projectDir, "*.cs", recursive: true);
        Assert.Contains(generated, x => x.EndsWith("MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(generated, x => x.EndsWith("MyTableEndpoint.cs", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(generated, x => x.EndsWith("MyTableColumns.cs", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(generated, x => x.Replace('\\', '/').EndsWith(
            "/Modules/Some/Module/MyTable/MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
        var dialog = fileSystem.ReadAllText(projectDir + "/Modules/Some/Module/MyTable/MyTableDialog.tsx");
        Assert.Contains("../../../ServerTypes/Some/Module", dialog, StringComparison.Ordinal);

        var sergen = fileSystem.ReadAllText(projectDir + "/sergen.json");
        Assert.Contains("Some.Module", sergen, StringComparison.Ordinal);
    }

    [Fact]
    public void Generate_WithEmptyModule_WritesFilesUnderRootModulesFolder()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "*"]);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
        var rowPath = projectDir + "/Modules/MyTable/MyTableRow.cs";
        var dialogPath = projectDir + "/Modules/MyTable/MyTableDialog.tsx";
        Assert.True(fileSystem.FileExists(rowPath));
        var dialog = fileSystem.ReadAllText(dialogPath);
        // there is no index file for the types that are not in a module
        Assert.Contains("import { MyTableRow } from \"../ServerTypes/MyTableRow\"", dialog, StringComparison.Ordinal);
        Assert.True(fileSystem.FileExists(projectDir + "/Modules/ServerTypes/MyTableRow.ts"));
        Assert.Contains("registerClass(\"My.\")", dialog, StringComparison.Ordinal);
        Assert.Matches(@"namespace My\s*[;{]", fileSystem.ReadAllText(rowPath));
    }

    [Theory]
    [InlineData(".Module")]
    [InlineData("Module.")]
    [InlineData("Some..Module")]
    [InlineData("Some.Module-Name")]
    [InlineData("2Some.Module")]
    [InlineData("Some.class")]
    public void Generate_ReturnsInvalidArguments_ForInvalidModuleName(string module)
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", module]);

        var result = command.Run();

        Assert.Equal(ExitCodes.InvalidArguments, result);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message == "Module name must be a dot-separated sequence of valid C# namespace identifiers.");
    }

    [Theory]
    [InlineData("2MyTable")]
    [InlineData("My-Table")]
    [InlineData("My.Table")]
    [InlineData("class")]
    public void Generate_ReturnsInvalidArguments_ForInvalidIdentifier(string identifier)
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Test",
             "--cls", identifier]);

        var result = command.Run();

        Assert.Equal(ExitCodes.InvalidArguments, result);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message == "Identifier must be a valid C# identifier.");
    }

    [Theory]
    [InlineData("My-Table")]
    [InlineData("")]
    public void Generate_Rejects_InvalidInteractiveIdentifier(string identifier)
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();
        console.PromptResults.Enqueue(new List<string> { "MyTable" });
        console.PromptResults.Enqueue("TestModule");
        console.PromptResults.Enqueue(identifier);

        var command = CreateCommand(fileSystem, console, ["--cnk", DefaultConnectionAttribute.Key]);

        var result = command.Run();

        Assert.Equal(ExitCodes.InvalidArguments, result);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message == "Identifier must be a valid C# identifier.");
    }

    [Theory]
    [InlineData("Some..Module")]
    [InlineData("")]
    public void Generate_Rejects_InvalidInteractiveModule(string module)
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();
        console.PromptResults.Enqueue(new List<string> { "MyTable" });
        console.PromptResults.Enqueue(module);

        var command = CreateCommand(fileSystem, console, ["--cnk", DefaultConnectionAttribute.Key]);

        var result = command.Run();

        Assert.Equal(ExitCodes.InvalidArguments, result);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message == "Module name must be a dot-separated sequence of valid C# namespace identifiers.");
    }

    [Fact]
    public void Generate_Interactive_SelectsTablesAndWhatToGenerate()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        var config = SqliteConfig(db.ConnectionString, saveGeneratedTables: false);
        AddConfig(fileSystem, config);
        var console = new MockGeneratorConsole();
        console.PromptResults.Enqueue(new List<string> { "MyTable" });
        console.PromptResults.Enqueue("TestModule");
        console.PromptResults.Enqueue("MyTable");
        console.PromptResults.Enqueue("Test:Permission");
        console.PromptResults.Enqueue(new List<string> { "Row" });

        var command = CreateCommand(fileSystem, console, ["--cnk", DefaultConnectionAttribute.Key]);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);

        var generated = fileSystem.GetFiles(projectDir, "*.cs", recursive: true);
        Assert.Contains(generated, x => x.EndsWith("MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(generated, x => x.EndsWith("MyTableColumns.cs", StringComparison.OrdinalIgnoreCase));

        Assert.False(fileSystem.FileExists(projectDir + "/sergen.json") &&
            fileSystem.ReadAllText(projectDir + "/sergen.json").Contains("MyTable",
                StringComparison.Ordinal));
    }

    [Fact]
    public void Generate_ReturnsNoTablesSelected_WhenPromptReturnsEmpty()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString));
        var console = new MockGeneratorConsole();
        console.PromptResults.Enqueue(new List<string>());

        var command = CreateCommand(fileSystem, console, ["--cnk", DefaultConnectionAttribute.Key]);

        var result = command.Run();

        Assert.Equal(ExitCodes.NoTablesSelected, result);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message == "No tables selected!");
    }

    [Fact]
    public void Generate_ReturnsInvalidTable_WhenTableNotFound()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString));
        var console = new MockGeneratorConsole();

        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "Missing"]);

        var result = command.Run();

        Assert.Equal(ExitCodes.InvalidTable, result);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message == "Can't find table with name: Missing!");
    }

    [Fact]
    public void Generate_UsesAppSettingsConnection_AndGlobalUsings()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddFile(fileSystem, projectFile, csproj);
        fileSystem.Directory.SetCurrentDirectory(projectDir);
        var config = new GeneratorConfig
        {
            RootNamespace = "My",
            EndOfLine = "lf",
            IncludeGlobalUsings = ["Extra.Using"]
        };
        AddFile(fileSystem, projectDir + "/sergen.json", config.SaveToJson());
        AddFile(fileSystem, projectDir + "/appsettings.json", $$"""
            {
                "Data": {
                    "{{DefaultConnectionAttribute.Key}}": {
                        "ConnectionString": "{{db.ConnectionString}}",
                        "ProviderName": "Microsoft.Data.Sqlite"
                    }
                }
            }
            """);
        var console = new MockGeneratorConsole();
        var globalUsings = new Dictionary<string, string?>
        {
            ["Serenity"] = null,
            ["Alias"] = "Target"
        };

        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Test",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "R"],
            globalUsings, [typeof(GenerateCommand).Assembly.Location]);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
        var generated = fileSystem.GetFiles(projectDir, "*.cs", recursive: true);
        Assert.Contains(generated, x => x.EndsWith("MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Generate_UpdatesExistingConfigTable()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        var config = SqliteConfig(db.ConnectionString);
        config.Connections![0].Tables!.Add(new GeneratorConfig.Table
        {
            Tablename = "MyTable",
            Identifier = "Old",
            Module = "OldModule"
        });
        AddConfig(fileSystem, config);
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Test",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "R"]);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
        Assert.Contains("Test", fileSystem.ReadAllText(projectDir + "/sergen.json"),
            StringComparison.Ordinal);
    }

    private static string GenerateRowText(string? nullable)
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Test",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "R"],
            nullable: nullable);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
        var rowFile = fileSystem.GetFiles(projectDir, "*.cs", recursive: true)
            .Single(x => x.EndsWith("MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
        return fileSystem.ReadAllText(rowFile);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("disable")]
    [InlineData("unknown")]
    public void Generate_Without_Nullable_Does_Not_Annotate_Row(string? nullable)
    {
        var text = GenerateRowText(nullable);

        // user owned sergen g output should have neither nullable annotations nor a directive
        Assert.DoesNotContain("#nullable", text);
        Assert.DoesNotContain("= null!", text);
    }

    [Theory]
    [InlineData("enable")]
    [InlineData("annotations")]
    public void Generate_With_Nullable_Annotates_Row_Without_Directive(string? nullable)
    {
        var text = GenerateRowText(nullable);

        // even for annotations, sergen g output should be annotation correct,
        // so that it does not break when the user later switches to enable.
        // It should not emit a directive as it is user owned and may be edited.
        Assert.DoesNotContain("#nullable", text);
        Assert.Contains("= null!", text);
    }

    [Fact]
    public void Generate_Ignores_ApplicationMetadataErrors_WhenAssemblyInvalid()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--tbl", "MyTable", "--mod", "Test",
             "--cls", "MyTable", "--pms", "Test:Permission", "--wtg", "R"],
            assemblyList: ["/no/such/assembly.dll"]);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
    }
private static string[] NonInteractiveArgs(string table = "MyTable", string? extra = null)
    {
        var args = new List<string>
        {
            "--cnk", DefaultConnectionAttribute.Key,
            "--tbl", table,
            "--mod", "Some.Module",
            "--cls", table,
            "--pms", "Test:Permission",
            "--wtg", "*",
            "--no-interactive"
        };
        if (extra != null)
            args.Add(extra);
        return [.. args];
    }

    [Fact]
    public void Generate_NonInteractive_Does_Not_Prompt()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console, NonInteractiveArgs());

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
        Assert.DoesNotContain(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Prompt);
        Assert.Empty(console.PromptResults);
        Assert.Contains(fileSystem.GetFiles(projectDir, "*.cs", recursive: true),
            x => x.EndsWith("MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Generate_NonInteractive_DefaultsWhatToGenerate_WhenNotSpecified()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();
        var args = NonInteractiveArgs().Where(x => x != "--wtg" && x != "*").ToArray();
        var command = CreateCommand(fileSystem, console, args);

        var result = command.Run();

        Assert.Equal(ExitCodes.Success, result);
        Assert.DoesNotContain(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Prompt);

        // the interactive default is everything
        var generated = fileSystem.GetFiles(projectDir, "*.cs", recursive: true);
        Assert.Contains(generated, x => x.EndsWith("MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(generated, x => x.EndsWith("MyTableColumns.cs", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(generated, x => x.EndsWith("MyTableEndpoint.cs", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Generate_NonInteractive_WithoutTable_Fails_Instead_Of_Asking()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            ["--cnk", DefaultConnectionAttribute.Key, "--no-interactive"]);

        var result = command.Run();

        Assert.Equal(ExitCodes.NoTablesSelected, result);
        Assert.DoesNotContain(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Prompt);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message.Contains("--table", StringComparison.Ordinal));
    }

private static string EditGeneratedFile(MockFileSystem fileSystem)
    {
        var rowFile = fileSystem.GetFiles(projectDir, "*.cs", recursive: true)
            .First(x => x.EndsWith("MyTableRow.cs", StringComparison.OrdinalIgnoreCase));
        fileSystem.WriteAllText(rowFile, fileSystem.ReadAllText(rowFile) + "// edited by hand");
        return rowFile;
    }

    [Fact]
    public void Generate_NonInteractive_WithoutOverwrite_Fails_When_File_Would_Change()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();

        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, NonInteractiveArgs()).Run());

        var rowFile = EditGeneratedFile(fileSystem);
        console.WriteCalls.Clear();

        // nobody can be asked, and --overwrite was not specified: refuse, and
        // say which switch would have allowed it
        Assert.Equal(ExitCodes.OverwriteRefused,
            CreateCommand(fileSystem, console, NonInteractiveArgs()).Run());

        Assert.DoesNotContain(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Prompt);
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message.Contains("--overwrite", StringComparison.Ordinal));
        Assert.Empty(fileSystem.GetFiles(projectDir, "*.bak", recursive: true));
        Assert.Contains("// edited by hand", fileSystem.ReadAllText(rowFile), StringComparison.Ordinal);
    }

    [Fact]
    public void Generate_NonInteractive_WithForce_Replaces_Without_Backup()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();

        var args = NonInteractiveArgs().Append("--overwrite:force").ToArray();
        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        var rowFile = EditGeneratedFile(fileSystem);

        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        Assert.DoesNotContain(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Prompt);
        Assert.DoesNotContain("// edited by hand", fileSystem.ReadAllText(rowFile), StringComparison.Ordinal);
        Assert.Empty(fileSystem.GetFiles(projectDir, "*.bak", recursive: true));
    }

    [Fact]
    public void Generate_NonInteractive_WithBareOverwrite_Behaves_Like_Yes()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();

        var args = NonInteractiveArgs().Append("--overwrite").ToArray();
        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        var rowFile = EditGeneratedFile(fileSystem);

        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        // "yes": replaced, with the hand edit kept in a backup
        Assert.DoesNotContain("// edited by hand", fileSystem.ReadAllText(rowFile), StringComparison.Ordinal);
        Assert.Contains(fileSystem.GetFiles(projectDir, "*.bak", recursive: true),
            x => fileSystem.ReadAllText(x).Contains("// edited by hand", StringComparison.Ordinal));
    }

    [Fact]
    public void Generate_NonInteractive_WithSkip_Keeps_Existing_Files_And_Succeeds()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();

        var args = NonInteractiveArgs().Append("--overwrite:skip").ToArray();
        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        var rowFile = EditGeneratedFile(fileSystem);

        // skipping is not an error: CI can run it over a partially hand-edited module
        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        Assert.DoesNotContain(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Prompt);
        Assert.Contains("// edited by hand", fileSystem.ReadAllText(rowFile), StringComparison.Ordinal);
        Assert.Empty(fileSystem.GetFiles(projectDir, "*.bak", recursive: true));
    }

    [Fact]
    public void Generate_Rejects_Invalid_Overwrite_Value()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();
        var command = CreateCommand(fileSystem, console,
            NonInteractiveArgs().Append("--overwrite:maybe").ToArray());

        Assert.Equal(ExitCodes.InvalidArguments, command.Run());
        Assert.Contains(console.WriteCalls, x =>
            x.type == MockGeneratorConsole.CallType.Error &&
            x.message.Contains("--overwrite", StringComparison.Ordinal) &&
            x.message.Contains("maybe", StringComparison.Ordinal) &&
            x.message.Contains("skip", StringComparison.Ordinal));
    }

    [Fact]
    public void Generate_NonInteractive_WithOverwrite_BacksUp_Instead_Of_Asking()
    {
        using var db = new MemorySqliteDb("MyTable");

        var fileSystem = new MockFileSystem();
        AddConfig(fileSystem, SqliteConfig(db.ConnectionString, saveGeneratedTables: false));
        var console = new MockGeneratorConsole();

        var args = NonInteractiveArgs().Append("--overwrite:yes").ToArray();
        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        var rowFile = EditGeneratedFile(fileSystem);

        Assert.Equal(ExitCodes.Success, CreateCommand(fileSystem, console, args).Run());

        // nobody was asked, and the hand edit was kept in a backup next to the file
        Assert.DoesNotContain(console.WriteCalls, x => x.type == MockGeneratorConsole.CallType.Prompt);
        var backups = fileSystem.GetFiles(projectDir, "*.bak", recursive: true);
        Assert.Contains(backups, x => x.Contains("MyTableRow.cs", StringComparison.OrdinalIgnoreCase) &&
            fileSystem.ReadAllText(x).Contains("// edited by hand", StringComparison.Ordinal));
        Assert.DoesNotContain("// edited by hand", fileSystem.ReadAllText(rowFile), StringComparison.Ordinal);
    }
}

