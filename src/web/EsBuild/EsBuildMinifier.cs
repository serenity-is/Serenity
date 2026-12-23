using Microsoft.Extensions.Logging;
using System.IO;

namespace Serenity.Web.EsBuild;

internal class EsBuildMinifier(ILogger<EsBuildMinifier>? logger = null,
    Func<IEsBuildCLI>? cliFactory = null, TimeProvider? timeProvider = null) : ICssMinifier, IScriptMinifier
{
    // shared, as the minifiers of the scripts and styles are different instances
    private static readonly EsBuildCLISource sharedCLISource = new(CreateCLI);

    private readonly EsBuildCLISource cliSource = cliFactory is null ? sharedCLISource : new(cliFactory, timeProvider);

    private static EsBuildCLI CreateCLI()
    {
        var downloader = new EsBuildDownloader();
        string executablePath;
        try
        {
            executablePath = downloader.Download(targetDirectory: GetUserDirectory());
        }
        catch (Exception ex) when (ex.GetBaseException() is IOException or UnauthorizedAccessException)
        {
            // e.g. a service account that can't write to its profile
            executablePath = downloader.Download(targetDirectory: Directory.CreateTempSubdirectory("esbuild-").FullName);
        }
        return new EsBuildCLI(executablePath);
    }

    /// <summary>
    /// Gets a folder that only the current user can write to, as the executable in it is run, unlike the shared
    /// temporary folder.
    /// </summary>
    internal static string GetUserDirectory()
    {
        var localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        return string.IsNullOrEmpty(localData) ?
            Directory.CreateTempSubdirectory("esbuild-").FullName :
            Path.Combine(localData, "Serenity", "esbuild");
    }

    /// <summary>
    /// Gets the CLI, or null if it isn't available. The bundles that are created meanwhile are not minified, so they are
    /// created again after a while.
    /// </summary>
    private IEsBuildCLI? GetCLI()
    {
        IEsBuildCLI? cli = null;
        try
        {
            return cli = cliSource.Get();
        }
        finally
        {
            if (cli is null)
                TemporaryContentScope.Mark();
        }
    }

    public CssMinifyResult MinifyCss(string source, CssMinifyOptions options)
    {
        try
        {
            if (GetCLI() is not { } cli)
                return new CssMinifyResult { Code = source, HasErrors = true };

            return new CssMinifyResult
            {
                Code = cli.MinifyCss(source, options.LineBreakThreshold == 0 ?
                    int.MaxValue - 1000 : options.LineBreakThreshold)
            };
        }
        catch (Exception ex)
        {
            logger?.LogError(ex, "Error minifying CSS");
            return new CssMinifyResult { Code = source, HasErrors = true };
        }
    }

    public ScriptMinifyResult MinifyScript(string source, ScriptMinifyOptions options)
    {
        try
        {
            if (GetCLI() is not { } cli)
                return new ScriptMinifyResult { Code = source, HasErrors = true };

            return new ScriptMinifyResult
            {
                Code = cli.MinifyScript(source, options.LineBreakThreshold == 0 ?
                    int.MaxValue - 1000 : options.LineBreakThreshold)
            };
        }
        catch (Exception ex)
        {
            logger?.LogError(ex, "Error minifying script");
            return new ScriptMinifyResult { Code = source, HasErrors = true };
        }
    }
}
