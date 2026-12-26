using System.Data.Common;

namespace Serenity.CodeGenerator;

public partial class GenerateCommand
{
    private static void UpdateConfigTableFor(EntityModelInputs inputs, 
        GeneratorConfig.Connection? confConnection)
    {
        var tableName = string.IsNullOrEmpty(inputs.Schema) ? inputs.Table : (inputs.Schema + "." + inputs.Table);

        var confTable = confConnection?.Tables?.FirstOrDefault(x => string.Compare(x.Tablename, tableName,
            StringComparison.OrdinalIgnoreCase) == 0);

        if (confConnection == null)
        {
            confConnection = new GeneratorConfig.Connection
            {
                Key = inputs.ConnectionKey
            };
            (inputs.Config.Connections ??= []).Add(confConnection);
        }

        if (confTable == null)
        {
            confTable = new GeneratorConfig.Table
            {
                Identifier = inputs.Identifier,
                Module = inputs.Module,
                PermissionKey = inputs.PermissionKey,
                Tablename = string.IsNullOrEmpty(inputs.Schema) ? inputs.Table : (inputs.Schema + "." + inputs.Table)
            };

            (confConnection.Tables ??= []).Add(confTable);
        }
        else
        {
            confTable.Identifier = inputs.Identifier;
            confTable.Module = inputs.Module;
            confTable.PermissionKey = inputs.PermissionKey;
        }
    }

    private static void RegisterSqlProviders()
    {
#if !NoDbProviders
        DbProviderFactories.RegisterFactory("Microsoft.Data.SqlClient",
            Microsoft.Data.SqlClient.SqlClientFactory.Instance);
        DbProviderFactories.RegisterFactory("System.Data.SqlClient",
            Microsoft.Data.SqlClient.SqlClientFactory.Instance);
#endif
    }

    /// <summary>
    /// Registers the database provider of a connection from the build output or the restored packages of the project,
    /// unless it is already registered, e.g. it comes with the tool, or it is not a known one.
    /// </summary>
    private bool RegisterProjectProvider(string? providerName, GeneratorConfig config)
    {
        if (string.IsNullOrEmpty(providerName) ||
            !ProjectDbProviders.IsKnown(providerName) ||
            DbProviderFactories.TryGetFactory(providerName, out _))
            return true;

        // the project may not be built yet, so there is no error when it has no output
        var assemblyFiles = Project.GetAssemblyList(config.ServerTypings?.Assemblies, quiet: true) ?? [];

        bool tryLoad(out DbProviderFactory? factory, out string? error) =>
            ProjectDbProviders.TryLoad(providerName, assemblyFiles.Select(x => FileSystem.GetFullPath(x)),
                Project.GetProjectAssetsFile(), Project.GetTargetFramework(), out factory, out error);

        if (!tryLoad(out var factory, out var error))
        {
            // it may not be restored yet, or not after the reference was added
            Console.WriteLine(string.Format(CultureInfo.CurrentCulture, Texts.DbProviderRestoring, providerName));
            if (!Project.Restore() || !tryLoad(out factory, out error))
            {
                Error(error!);
                return false;
            }
        }

        DbProviderFactories.RegisterFactory(providerName, factory!);
        return true;
    }

    private static ConnectionStringOptions ParseConnectionStrings(IFileSystem fileSystem,
        string csproj, GeneratorConfig config)
    {
        var projectDir = fileSystem.GetDirectoryName(csproj);
        var options = new ConnectionStringOptions();
        foreach (var x in (config.Connections ?? []).Where(x => !string.IsNullOrEmpty(x.ConnectionString)))
        {
            options[x.Key] = new ConnectionStringEntry
            {
                ConnectionString = x.ConnectionString,
                ProviderName = x.ProviderName,
                Dialect = x.Dialect
            };
        }

        // not so nice fix for relative paths, e.g. sqlite etc., which are relative to the output folder
        var baseDir = string.IsNullOrEmpty(projectDir) ? "." : projectDir;

        foreach (var name in config.GetAppSettingsFiles())
        {
            var path = fileSystem.Combine(projectDir, name);
            if (fileSystem.FileExists(path))
            {
                var appSettings = JSON.ParseTolerant<AppSettingsFormat>(fileSystem.ReadAllText(path).TrimToNull() ?? "{}");
                if (appSettings?.Data != null)
                    foreach (var data in appSettings.Data)
                    {
                        if (data.Value is null)
                            continue;

                        // a file can change only some values of a connection, e.g. appsettings.machine.json the provider
                        if (!options.TryGetValue(data.Key, out var entry))
                            options[data.Key] = entry = new ConnectionStringEntry();

                        if (!string.IsNullOrEmpty(data.Value.ConnectionString))
                            entry.ConnectionString = data.Value.ConnectionString
                                .Replace("../../..", baseDir, StringComparison.Ordinal)
                                .Replace(@"..\..\..", baseDir, StringComparison.Ordinal);

                        entry.ProviderName = data.Value.ProviderName.TrimToNull() ?? entry.ProviderName;
                        entry.Dialect = data.Value.Dialect.TrimToNull() ?? entry.Dialect;
                        entry.ServerVersion = data.Value.ServerVersion.TrimToNull() ?? entry.ServerVersion;
                    }
            }
        }

        foreach (var key in options.Where(x => string.IsNullOrEmpty(x.Value.ConnectionString)).Select(x => x.Key).ToList())
            options.Remove(key);

        return options;
    }

    private class AppSettingsFormat
    {
        public ConnectionStringOptions Data { get; set; }

        public AppSettingsFormat()
        {
            Data = [];
        }

        public class ConnectionInfo
        {
            public string? ConnectionString { get; set; }
            public string? ProviderName { get; set; }
        }
    }

    /// <summary>
    /// Parses the value of "--overwrite": yes/no/force, with the usual aliases.
    /// </summary>
    private static bool TryParseOverwriteMode(string value, out OverwriteMode mode)
    {
        switch ((value ?? "").Trim().ToLowerInvariant())
        {
            // "--overwrite" on its own means "yes": replace, keeping a backup
            case "":
            case "y":
            case "yes":
            case "true":
            case "backup":
                mode = OverwriteMode.Backup;
                return true;

            case "n":
            case "no":
            case "false":
                mode = OverwriteMode.Fail;
                return true;

            case "s":
            case "skip":
                mode = OverwriteMode.Skip;
                return true;

            case "f":
            case "force":
            case "overwrite":
                mode = OverwriteMode.Force;
                return true;

            default:
                mode = OverwriteMode.Ask;
                return false;
        }
    }

    private void Error(string error)
    {
        Console.Error(error);
        Console.WriteLine();
    }

    private static bool IsValidModuleName(string? module)
    {
        return string.IsNullOrEmpty(module) ||
            module.Split('.').All(segment =>
                IsValidCSharpIdentifier(segment));
    }

    private static bool IsValidCSharpIdentifier(string? identifier)
    {
        return !string.IsNullOrEmpty(identifier) &&
            Serenity.CodeGeneration.CSharpSyntaxRules.IsValidIdentifier(identifier, ignoreKeywords: false);
    }

    private static string InvalidModuleNameMessage =>
        "Module name must be a dot-separated sequence of valid C# namespace identifiers.";

    private static string InvalidIdentifierMessage =>
        "Identifier must be a valid C# identifier.";

    [GeneratedRegex(@"\<TargetFramework\>\s*netcoreapp\.[^<]<\/TargetFramework\>", RegexOptions.Multiline | RegexOptions.Compiled)]
    private static partial Regex NetCoreAppRegex();

    [GeneratedRegex(@"\<TargetFramework\>\s*net[5-7]\.[^<]*<\/TargetFramework\>", RegexOptions.Multiline | RegexOptions.Compiled)]
    private static partial Regex Net567Regex();

}
