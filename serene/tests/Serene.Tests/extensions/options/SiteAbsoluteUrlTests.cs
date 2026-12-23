using System.Threading;
using Microsoft.AspNetCore.HostFiltering;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Http.Features;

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

    private sealed class TestServer : IServer, IServerAddressesFeature
    {
        public TestServer(params string[] addresses)
        {
            Addresses = [.. addresses];
            Features.Set<IServerAddressesFeature>(this);
        }

        public IFeatureCollection Features { get; } = new FeatureCollection();
        public ICollection<string> Addresses { get; }
        public bool PreferHostingUrls { get; set; }
        public void Dispose() { }
        public Task StartAsync<TContext>(IHttpApplication<TContext> application, CancellationToken cancellationToken) where TContext : notnull => Task.CompletedTask;
        public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    [Theory]
    // any host, so the address of the server
    [InlineData(null, "http://localhost:5010/", "http://localhost:5010")]
    [InlineData("*", "http://localhost:80/", "https://*:443", "http://*:80")]
    [InlineData(null, "https://localhost:443/", "https://[::]:443")]
    // a host the application allows, or that the server has itself
    [InlineData("request.example.com", "https://request.example.com/", "http://localhost:5010")]
    [InlineData(null, "https://request.example.com/", "https://request.example.com:443")]
    // the server doesn't tell
    [InlineData(null, "https://request.example.com/")]
    public void GetInternalUrl_Only_Uses_A_Host_That_Can_Be_Trusted(string? allowedHost, string expected, params string[] addresses)
    {
        var hosts = new HostFilteringOptions { AllowedHosts = allowedHost is null ? [] : [allowedHost] };
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(new EnvironmentSettings()), RequestTo("request.example.com"),
            new MockOptionsMonitor<HostFilteringOptions>(hosts), logger: null, new TestServer(addresses));

        Assert.Equal(new Uri(expected), new Uri(siteUrl.GetInternalUrl()));
        Assert.Equal("https://request.example.com/", siteUrl.GetExternalUrl());
    }

    [Fact]
    public void GetInternalUrl_Has_The_Base_Path_Of_The_Request()
    {
        var accessor = RequestTo("request.example.com");
        accessor.HttpContext!.Request.PathBase = "/app";
        var siteUrl = new SiteAbsoluteUrl(new MockOptionsMonitor<EnvironmentSettings>(new EnvironmentSettings()), accessor,
            hostFilteringOptions: null, logger: null, new TestServer("http://localhost:5010"));

        Assert.Equal("http://localhost:5010/app/", siteUrl.GetInternalUrl());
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
