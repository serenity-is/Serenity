using Microsoft.AspNetCore.HostFiltering;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace Serenity.Extensions;

public class SiteUrlStartupCheckTests
{
    private sealed class Logger : RecordingLogger, ILogger<SiteUrlStartupCheck>
    {
    }

    private sealed class HostEnvironment(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "Test";
        public string ContentRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class OwnSiteUrl : ISiteAbsoluteUrl
    {
        public string GetExternalUrl() => "https://own.example.com";
        public string GetInternalUrl() => "https://own.example.com";
    }

    [Theory]
    [InlineData("Production", null, null, false, 1)]
    [InlineData("Production", " ", "*", false, 1)]
    [InlineData("Production", "https://www.example.com", null, false, 0)]
    [InlineData("Production", null, "www.example.com", false, 0)]
    [InlineData("Production", null, null, true, 0)]
    [InlineData("Development", null, null, false, 0)]
    public async Task Warns_When_A_Production_Site_Does_Not_Know_Its_Url(string environment, string? externalUrl, string? allowedHost,
        bool ownService, int expected)
    {
        var settings = new MockOptionsMonitor<EnvironmentSettings>(new EnvironmentSettings { SiteExternalUrl = externalUrl });
        var hosts = new MockOptionsMonitor<HostFilteringOptions>(new() { AllowedHosts = allowedHost is null ? [] : [allowedHost] });
        var logger = new Logger();
        var check = new SiteUrlStartupCheck(ownService ? new OwnSiteUrl() : new SiteAbsoluteUrl(settings), settings,
            new HostEnvironment(environment), logger, hosts);

        await check.StartAsync(TestContext.Current.CancellationToken);

        Assert.Equal(expected, logger.Entries.Count);

        // it doesn't start then when the settings require the address
        settings.CurrentValue.RequireSiteUrl = true;
        if (expected == 0)
            await check.StartAsync(TestContext.Current.CancellationToken);
        else
            Assert.Contains("SiteExternalUrl", (await Assert.ThrowsAsync<InvalidOperationException>(() =>
                check.StartAsync(TestContext.Current.CancellationToken))).Message);
        Assert.Equal(expected, logger.Entries.Count);
    }
}
