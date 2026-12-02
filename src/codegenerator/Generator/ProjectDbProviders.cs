using System.Data.Common;
using System.Diagnostics.CodeAnalysis;
using System.IO;
using System.Runtime.Loader;

namespace Serenity.CodeGenerator;

/// <summary>
/// Loads the database providers that don't come with the tool from the build output or the restored packages of the
/// project, which references the one it uses.
/// </summary>
public static class ProjectDbProviders
{
    private static readonly DbProviderCandidate mySqlConnector = new("MySqlConnector", "MySqlConnector",
        "MySqlConnector.MySqlConnectorFactory");

    private static readonly Dictionary<string, DbProviderCandidate[]> candidates = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Microsoft.Data.Sqlite"] = [new("Microsoft.Data.Sqlite", "Microsoft.Data.Sqlite",
            "Microsoft.Data.Sqlite.SqliteFactory")],
        ["Npgsql"] = [new("Npgsql", "Npgsql", "Npgsql.NpgsqlFactory")],
        ["FirebirdSql.Data.FirebirdClient"] = [new("FirebirdSql.Data.FirebirdClient", "FirebirdSql.Data.FirebirdClient",
            "FirebirdSql.Data.FirebirdClient.FirebirdClientFactory")],
        ["MySqlConnector"] = [mySqlConnector],
        ["MySql.Data.MySqlClient"] = [mySqlConnector, new("MySql.Data", "MySql.Data",
            "MySql.Data.MySqlClient.MySqlClientFactory")],
        ["Oracle.ManagedDataAccess.Client"] = [new("Oracle.ManagedDataAccess.Core", "Oracle.ManagedDataAccess",
            "Oracle.ManagedDataAccess.Client.OracleClientFactory")]
    };

    /// <summary>
    /// Whether a provider can be loaded from a project.
    /// </summary>
    /// <param name="providerName">The provider name of a connection.</param>
    public static bool IsKnown(string providerName) => candidates.ContainsKey(providerName);

    /// <summary>
    /// Loads a known provider from the build output of a project, or the packages it is restored with.
    /// </summary>
    /// <param name="providerName">The provider name of a connection.</param>
    /// <param name="assemblyFiles">The full paths of the output assemblies of the project, none when it is not built.</param>
    /// <param name="assetsFile">The project.assets.json file of the project, or null when it is not restored.</param>
    /// <param name="targetFramework">The target framework of the project.</param>
    /// <param name="factory">The factory of the provider.</param>
    /// <param name="error">Why it could not be loaded.</param>
    /// <returns>True if it is loaded.</returns>
    public static bool TryLoad(string providerName, IEnumerable<string> assemblyFiles, string? assetsFile,
        string? targetFramework, [NotNullWhen(true)] out DbProviderFactory? factory, [NotNullWhen(false)] out string? error)
    {
        ArgumentNullException.ThrowIfNull(providerName);
        ArgumentNullException.ThrowIfNull(assemblyFiles);

        factory = null;
        error = null;
        var list = candidates[providerName];

        var sources = assemblyFiles.Select(x => (file: x, create: (Func<ProjectLoadContext>)(() => ProjectLoadContext.ForOutput(x))));
        if (assetsFile is not null)
            sources = sources.Append((assetsFile, () => ProjectLoadContext.ForPackages(
                ProjectPackages.Load(assetsFile, targetFramework))));

        foreach (var (file, create) in sources)
        {
            foreach (var candidate in list)
            {
                try
                {
                    factory = Load(create(), candidate);
                    if (factory is not null)
                    {
                        error = null;
                        return true;
                    }
                }
                catch (Exception ex)
                {
                    var inner = ex is TargetInvocationException or TypeInitializationException ? ex.InnerException ?? ex : ex;
                    error ??= string.Format(CultureInfo.CurrentCulture, Texts.DbProviderLoadError, candidate.Package,
                        file, inner.Message);
                }
            }
        }

        error ??= string.Format(CultureInfo.CurrentCulture, Texts.DbProviderNotFound, providerName,
            string.Join(" or ", list.Select(x => x.Package)));
        return false;
    }

    private static DbProviderFactory? Load(ProjectLoadContext context, DbProviderCandidate candidate)
    {
        Assembly assembly;
        try
        {
            assembly = context.LoadFromAssemblyName(new AssemblyName(candidate.Assembly));
        }
        catch (FileNotFoundException)
        {
            // the project doesn't reference this one
            return null;
        }

        // one of this process is not the one of the project
        if (AssemblyLoadContext.GetLoadContext(assembly) != context)
            return null;

        return assembly.GetType(candidate.FactoryType, throwOnError: true)!
            .GetField("Instance", BindingFlags.Public | BindingFlags.Static)?.GetValue(null) as DbProviderFactory;
    }
}
