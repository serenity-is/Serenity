namespace Serenity.Web.EsBuild;

public class EsBuildCLISourceTests
{
    private sealed class ManualTime : TimeProvider
    {
        public TimeSpan Elapsed { get; set; }
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;
        public override long GetTimestamp() => Elapsed.Ticks;
    }

    private sealed class FakeCLI : IEsBuildCLI
    {
        public string MinifyCss(string code, int lineLimit = 1000) => "CSS";
        public string MinifyScript(string code, int lineLimit = 1000) => "JS";
    }

    private sealed class Logger : RecordingLogger, Microsoft.Extensions.Logging.ILogger<EsBuildMinifier>
    {
    }

    [Fact]
    public void A_Failure_Is_Not_Repeated_For_Each_File_But_Tried_Again_Later()
    {
        var time = new ManualTime();
        var logger = new Logger();
        var available = false;
        var calls = 0;
        var minifier = new EsBuildMinifier(logger, () =>
        {
            calls++;
            return available ? new FakeCLI() : throw new TimeoutException("no network");
        }, time);

        for (var i = 0; i < 5; i++)
        {
            var css = minifier.MinifyCss("a{}", new CssMinifyOptions());
            Assert.True(css.HasErrors);
            Assert.Equal("a{}", css.Code);

            var script = minifier.MinifyScript("a", new ScriptMinifyOptions());
            Assert.True(script.HasErrors);
            Assert.Equal("a", script.Code);
        }

        Assert.Equal(1, calls);
        Assert.Single(logger.Entries);

        available = true;
        time.Elapsed += EsBuildCLISource.RetryAfter;

        Assert.Equal("JS", minifier.MinifyScript("a", new ScriptMinifyOptions()).Code);
        Assert.Equal("CSS", minifier.MinifyCss("a{}", new CssMinifyOptions()).Code);
        Assert.Equal(2, calls);
    }
}
