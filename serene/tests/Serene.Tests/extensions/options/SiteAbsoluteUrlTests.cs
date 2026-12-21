using Microsoft.AspNetCore.HostFiltering;

namespace Serenity.Extensions;

public class SiteAbsoluteUrlTests
{
    [Fact]
    public void Constructor_Throws_For_Null_EnvironmentSettings()
    {
        Assert.Throws<ArgumentNullException>(() => new SiteAbsoluteUrl(null!));
    }

    [Fact]
    public void GetExternalUrl_Throws_When_Unavailable()
    {
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(new EnvironmentSettings()));
        Assert.Throws<InvalidOperationException>(() => siteUrl.GetExternalUrl());
    }

    [Fact]
    public void GetExternalUrl_Uses_SiteExternalUrl_When_No_HttpContext()
    {
        var settings = new EnvironmentSettings { SiteExternalUrl = "https://external.example.com" };
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(settings));
        Assert.Equal("https://external.example.com", siteUrl.GetExternalUrl());
    }

    [Fact]
    public void Prefers_SiteExternalUrl_Over_The_Host_Of_The_Request()
    {
        // the host of a request is what its sender says, e.g. to get a password reset link to their site
        var settings = new EnvironmentSettings { SiteExternalUrl = " https://external.example.com " };
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(settings), RequestTo("request.example.com"));
        Assert.Equal("https://external.example.com", siteUrl.GetExternalUrl());
        Assert.Equal("https://external.example.com", siteUrl.GetInternalUrl());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")]
    public void GetExternalUrl_Uses_The_Request_Without_SiteExternalUrl(string? externalUrl)
    {
        var settings = new EnvironmentSettings { SiteExternalUrl = externalUrl };
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(settings), RequestTo("request.example.com"));
        Assert.Equal("https://request.example.com/", siteUrl.GetExternalUrl());
    }

    [Theory]
    [InlineData("request.example.com", null, 1)]
    [InlineData("request.example.com", "*", 1)]
    [InlineData("request.example.com", "request.example.com", 0)]
    [InlineData("localhost", null, 0)]
    public void Warns_Once_When_It_Uses_A_Host_That_Anyone_Can_Choose(string host, string? allowedHost, int expected)
    {
        var logger = new SiteAbsoluteUrlTestLogger();
        var hosts = new HostFilteringOptions { AllowedHosts = allowedHost is null ? [] : [allowedHost] };
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(new EnvironmentSettings()), RequestTo(host),
            new MockOptionsMonitor<HostFilteringOptions>(hosts), logger);

        siteUrl.GetExternalUrl();
        siteUrl.GetExternalUrl();

        Assert.Equal(expected, logger.Entries.Count);
    }

    private static MockHttpContextAccessor RequestTo(string host)
    {
        var context = new DefaultHttpContext();
        context.Request.Scheme = "https";
        context.Request.Host = new HostString(host);
        return new MockHttpContextAccessor { HttpContext = context };
    }

    [Fact]
    public void GetInternalUrl_Uses_SiteInternalUrl()
    {
        var settings = new EnvironmentSettings { SiteInternalUrl = "http://internal.example.com" };
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(settings));
        Assert.Equal("http://internal.example.com", siteUrl.GetInternalUrl());
    }

    [Fact]
    public void GetInternalUrl_Falls_Back_To_External()
    {
        var settings = new EnvironmentSettings { SiteExternalUrl = "https://external.example.com" };
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(settings));
        Assert.Equal("https://external.example.com", siteUrl.GetInternalUrl());
    }

    [Fact]
    public void GetInternalUrl_Throws_When_Unavailable()
    {
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(new EnvironmentSettings()));
        Assert.Throws<InvalidOperationException>(() => siteUrl.GetInternalUrl());
    }
}
