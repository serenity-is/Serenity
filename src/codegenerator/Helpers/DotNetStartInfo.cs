using System.Diagnostics;

namespace Serenity.CodeGenerator;

/// <summary>
/// Creates the start info of the dotnet commands that sergen runs.
/// </summary>
internal static class DotNetStartInfo
{
    /// <summary>The variable that turns the MSBuild server on or off for a dotnet command.</summary>
    internal const string UseMSBuildServerVariable = "DOTNET_CLI_USE_MSBUILD_SERVER";

    /// <summary>
    /// Creates the start info of a dotnet command that runs without the MSBuild server, which is on by default since the
    /// .NET 11 SDK. Sergen mostly runs in a build, where the server is busy or slow to start, so a command would wait
    /// for it, and write a warning, before it does the work itself.
    /// </summary>
    /// <param name="arguments">The arguments of the command.</param>
    /// <param name="redirectOutput">True to read the output of the command.</param>
    internal static ProcessStartInfo Create(string arguments, bool redirectOutput = false)
    {
        var startInfo = new ProcessStartInfo
        {
            FileName = "dotnet",
            Arguments = arguments,
            RedirectStandardOutput = redirectOutput,
            UseShellExecute = false
        };
        startInfo.Environment[UseMSBuildServerVariable] = "0";
        return startInfo;
    }
}
