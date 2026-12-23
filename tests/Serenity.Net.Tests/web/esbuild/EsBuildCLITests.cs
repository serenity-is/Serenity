using System.Diagnostics;
using System.Threading;

namespace Serenity.Web.EsBuild;

public class EsBuildCLITests
{
    private sealed class FakeStartedProcess : IStartedProcess
    {
        public System.IO.StringWriter Input { get; } = new();
        public string OutputText { get; set; } = "";
        public string ErrorText { get; set; } = "";
        public bool WaitResult { get; set; } = true;
        public int ExitCode { get; set; }
        public System.IO.StreamReader StandardOutput => new(new System.IO.MemoryStream(Encoding.UTF8.GetBytes(OutputText)));
        public System.IO.StreamReader StandardError => new(new System.IO.MemoryStream(Encoding.UTF8.GetBytes(ErrorText)));
        public System.IO.TextWriter StandardInput => Input;
        public bool EnableRaisingEvents { get; set; }
        public bool HasExited { get; set; }
        public bool WaitForExit(int milliseconds) => WaitResult;
        public bool Killed { get; private set; }
        public void Kill(bool entireProcessTree) => Killed = entireProcessTree;
    }

    [Fact]
    public void MinifyCss_Returns_Empty_For_Empty_Input()
    {
        Assert.Equal("", new EsBuildCLI("path").MinifyCss(""));
        Assert.Equal("", new EsBuildCLI("path").MinifyCss(null!));
    }

    [Fact]
    public void MinifyScript_Returns_Empty_For_Empty_Input()
    {
        Assert.Equal("", new EsBuildCLI("path").MinifyScript(""));
        Assert.Equal("", new EsBuildCLI("path").MinifyScript(null!));
    }

    [Fact]
    public void MinifyCss_Runs_CLI_With_Expected_Arguments()
    {
        var fake = new FakeStartedProcess { OutputText = "MINIFIED" };
        ProcessStartInfo? captured = null;
        var cli = new EsBuildCLI("esbuild", startInfo =>
        {
            captured = startInfo;
            return fake;
        });

        var result = cli.MinifyCss("body{}", 55);

        Assert.Equal("MINIFIED", result);
        Assert.Equal("esbuild", captured!.FileName);
        Assert.Contains("--minify", captured.Arguments);
        Assert.Contains("--loader=css", captured.Arguments);
        Assert.Contains("--line-limit=55", captured.Arguments);
        Assert.Contains("body{}", fake.Input.ToString());
    }

    [Fact]
    public void MinifyScript_Runs_CLI_With_Expected_Arguments()
    {
        var fake = new FakeStartedProcess { OutputText = "MINJS" };
        ProcessStartInfo? captured = null;
        var cli = new EsBuildCLI("esbuild", startInfo =>
        {
            captured = startInfo;
            return fake;
        });

        var result = cli.MinifyScript("var a = 1;");

        Assert.Equal("MINJS", result);
        Assert.Contains("--keep-names", captured!.Arguments);
    }

    [Fact]
    public void Run_Throws_On_Timeout()
    {
        var fake = new FakeStartedProcess { WaitResult = false };
        var cli = new EsBuildCLI("esbuild", _ => fake);

        Assert.Throws<OperationCanceledException>(() => cli.MinifyScript("var a = 1;"));
        Assert.True(fake.Killed);
    }

    /// <summary>
    /// Acts like a process whose standard output ends only after its errors are read, as the buffer of a pipe is limited.
    /// </summary>
    private sealed class PipedProcess(bool endsAfterErrors) : IStartedProcess, IDisposable
    {
        private readonly ManualResetEventSlim outputEnds = new();
        private readonly List<string> calls = [];

        /// <summary>Calls the function at its end, which returns when the other side closes the pipe.</summary>
        private sealed class PipeStream(string content, Action onEnd) : System.IO.Stream
        {
            private readonly System.IO.MemoryStream data = new(Encoding.UTF8.GetBytes(content));

            public override int Read(byte[] buffer, int offset, int count)
            {
                var read = data.Read(buffer, offset, count);
                if (read == 0)
                    onEnd();
                return read;
            }

            public override bool CanRead => true;
            public override bool CanSeek => false;
            public override bool CanWrite => false;
            public override long Length => throw new NotSupportedException();
            public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
            public override void Flush() { }
            public override long Seek(long offset, System.IO.SeekOrigin origin) => throw new NotSupportedException();
            public override void SetLength(long value) => throw new NotSupportedException();
            public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
        }

        public string[] Calls { get { lock (calls) return [.. calls]; } }
        private void Add(string call) { lock (calls) calls.Add(call); }

        public System.IO.StreamReader StandardOutput => new(new PipeStream("OUT", () => outputEnds.Wait(TimeSpan.FromSeconds(20))));
        public System.IO.StreamReader StandardError => new(new PipeStream("warning", () =>
        {
            if (endsAfterErrors)
                outputEnds.Set();
        }));
        public System.IO.TextWriter StandardInput { get; } = new System.IO.StringWriter();
        public bool EnableRaisingEvents { get; set; }
        public bool HasExited => outputEnds.IsSet;
        public int ExitCode => 0;
        public bool WaitForExit(int milliseconds) => outputEnds.Wait(milliseconds);
        public void Kill(bool entireProcessTree)
        {
            Add(entireProcessTree ? "KillTree" : "Kill");
            outputEnds.Set();
        }
        public void Dispose() => Add("Dispose");
    }

    [Fact]
    public void Run_Reads_The_Output_And_The_Errors_At_The_Same_Time()
    {
        var process = new PipedProcess(endsAfterErrors: true);
        var cli = new EsBuildCLI("esbuild", _ => process);
        var stopwatch = Stopwatch.StartNew();

        Assert.Equal("OUT", cli.MinifyScript("var a = 1;"));

        Assert.True(stopwatch.Elapsed < TimeSpan.FromSeconds(15));
        Assert.Equal(["Dispose"], process.Calls);
    }

    [Fact]
    public void Run_Ends_A_Process_That_Does_Not_Close_Its_Output()
    {
        var process = new PipedProcess(endsAfterErrors: false);
        var cli = new EsBuildCLI("esbuild", _ => process) { Timeout = TimeSpan.FromMilliseconds(200) };

        Assert.Throws<OperationCanceledException>(() => cli.MinifyScript("var a = 1;"));

        Assert.Equal(["KillTree", "Dispose"], process.Calls);
    }

    [Fact]
    public void Run_Throws_On_Non_Zero_ExitCode()
    {
        var fake = new FakeStartedProcess { ExitCode = 2, ErrorText = "bad" };
        var cli = new EsBuildCLI("esbuild", _ => fake);

        var exception = Assert.Throws<Exception>(() => cli.MinifyCss("body{}"));
        Assert.Contains("Error 2: bad", exception.Message);
    }
}
