using System.Diagnostics;

namespace Serenity.Web.EsBuild;

internal interface IEsBuildCLI
{
    string MinifyCss(string code, int lineLimit = 1000);
    string MinifyScript(string code, int lineLimit = 1000);
}

internal class EsBuildCLI(string? path = null, Func<ProcessStartInfo, IStartedProcess>? processFactory = null) : IEsBuildCLI
{
    /// <summary>
    /// The time that a run can take, from the first byte of the input to the end of the process.
    /// </summary>
    internal TimeSpan Timeout { get; set; } = TimeSpan.FromSeconds(30);

    private readonly string path = path ?? new EsBuildDownloader().Download();
    private readonly Func<ProcessStartInfo, IStartedProcess>? processFactory = processFactory;

    private string Run(string arguments, string stdin)
    {
        var startInfo = new ProcessStartInfo
        {
            FileName = path,
            Arguments = arguments,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true,
            StandardInputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
            StandardOutputEncoding = Encoding.UTF8
        };

        var process = processFactory?.Invoke(startInfo) ??
            new StartedProcess(Process.Start(startInfo) ?? throw new InvalidOperationException("Could not start esbuild process!"));

        using var disposeProcess = process as IDisposable;

        var stopwatch = Stopwatch.StartNew();
        int remaining() => (int)Math.Max(0, (Timeout - stopwatch.Elapsed).TotalMilliseconds);

        // all three at the same time, as the process waits when nobody reads one of its outputs and its buffer is full
        var output = process.StandardOutput.ReadToEndAsync();
        var error = process.StandardError.ReadToEndAsync();
        var input = Task.Run(() =>
        {
            using var writer = process.StandardInput;
            writer.Write(stdin ?? "");
            writer.WriteLine();
        });

        if (!WaitAll(output, error, input, remaining()) || !process.WaitForExit(remaining()))
        {
            Kill(process);
            throw new OperationCanceledException($"ESBuild CLI did not exit in {Timeout.TotalSeconds:0.#} seconds");
        }

        if (process.ExitCode != 0)
            throw new Exception($"Error {process.ExitCode}: {error.GetAwaiter().GetResult()}!");

        // the process may end before it reads all of its input, but not without an error code
        input.GetAwaiter().GetResult();

        return output.GetAwaiter().GetResult();
    }

    private static bool WaitAll(Task output, Task error, Task input, int milliseconds)
    {
        var all = Task.WhenAll(output, error, input);
        // the exceptions are thrown later, as the message of the process says more than a broken pipe
        return Task.WaitAny([all], milliseconds) >= 0;
    }

    private static void Kill(IStartedProcess process)
    {
        try
        {
            process.Kill(entireProcessTree: true);
        }
        catch
        {
            // it may have ended in the meantime
        }
    }

    public string MinifyCss(string code, int lineLimit = 1000)
    {
        if (string.IsNullOrEmpty(code))
            return "";
        var arguments = $"--minify --loader=css --line-limit={lineLimit}";
        return Run(arguments, code);
    }

    public string MinifyScript(string code, int lineLimit = 1000)
    {
        if (string.IsNullOrEmpty(code))
            return "";
        var arguments = $"--minify --keep-names --line-limit={lineLimit}";
        return Run(arguments, code);
    }
}
