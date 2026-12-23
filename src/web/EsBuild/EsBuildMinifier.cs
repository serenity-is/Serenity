using Microsoft.Extensions.Logging;
using System.IO;

namespace Serenity.Web.EsBuild;

internal class EsBuildMinifier(ILogger<EsBuildMinifier>? logger = null,
    Func<IEsBuildCLI>? cliFactory = null) : ICssMinifier, IScriptMinifier
{
    private IEsBuildCLI? cli;

    private IEsBuildCLI GetCLI()
    {
        if (cli != null)
            return cli;

        if (cliFactory != null)
            return (cli = cliFactory());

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
        return (cli = new EsBuildCLI(executablePath));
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

    public CssMinifyResult MinifyCss(string source, CssMinifyOptions options)
    {
        try
        {
            return new CssMinifyResult
            {
                Code = GetCLI().MinifyCss(source, options.LineBreakThreshold == 0 ?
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
            return new ScriptMinifyResult
            {
                Code = GetCLI().MinifyScript(source, options.LineBreakThreshold == 0 ?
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
