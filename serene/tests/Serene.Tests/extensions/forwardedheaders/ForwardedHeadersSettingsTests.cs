using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using System.Net;

namespace Serenity.Extensions;

public class ForwardedHeadersSettingsTests
{
    private static ForwardedHeadersOptions GetOptions(Dictionary<string, string?> settings)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        var services = new ServiceCollection();
        services.AddOptions();
        services.Configure<ForwardedHeadersSettings>(configuration.GetSection(ForwardedHeadersSettings.SectionKey));
        services.AddForwardedHeadersSettings();
        return services.BuildServiceProvider().GetRequiredService<IOptions<ForwardedHeadersOptions>>().Value;
    }

    [Fact]
    public void Defaults_Process_For_And_Proto_From_Loopback_Only()
    {
        var options = GetOptions([]);
        Assert.Equal(ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto, options.ForwardedHeaders);
        Assert.Equal([IPAddress.IPv6Loopback], options.KnownProxies);
        Assert.Single(options.KnownIPNetworks);
        Assert.Equal("X-Forwarded-For", options.ForwardedForHeaderName);
        Assert.Equal(1, options.ForwardLimit);
    }

    [Fact]
    public void Binds_Proxies_Networks_Header_And_Limit()
    {
        var options = GetOptions(new()
        {
            ["ForwardedHeaders:ForwardedHeaders"] = "XForwardedFor",
            ["ForwardedHeaders:KnownProxies:0"] = "10.0.0.4",
            ["ForwardedHeaders:KnownNetworks:0"] = "173.245.48.0/20",
            ["ForwardedHeaders:KnownNetworks:1"] = " 2400:cb00::/32 ",
            ["ForwardedHeaders:ForwardedForHeaderName"] = "CF-Connecting-IP",
            ["ForwardedHeaders:ForwardLimit"] = "2"
        });

        Assert.Equal(ForwardedHeaders.XForwardedFor, options.ForwardedHeaders);
        Assert.Contains(IPAddress.Parse("10.0.0.4"), options.KnownProxies);
        Assert.Contains(System.Net.IPNetwork.Parse("173.245.48.0/20"), options.KnownIPNetworks);
        Assert.Contains(System.Net.IPNetwork.Parse("2400:cb00::/32"), options.KnownIPNetworks);
        // the loopback ones are kept
        Assert.Contains(IPAddress.IPv6Loopback, options.KnownProxies);
        Assert.Equal("CF-Connecting-IP", options.ForwardedForHeaderName);
        Assert.Equal(2, options.ForwardLimit);
    }

    [Theory]
    [InlineData("KnownProxies:0", "not-an-ip")]
    [InlineData("KnownNetworks:0", "10.0.0.0")]
    [InlineData("ForwardLimit", "0")]
    public void Invalid_Values_Throw(string key, string value)
    {
        Assert.Throws<InvalidOperationException>(() => GetOptions(new() { ["ForwardedHeaders:" + key] = value }));
    }

    private static async Task<IPAddress?> RemoteAddressAfterMiddleware(string connectionIp, string header, string value)
    {
        var options = GetOptions(new()
        {
            ["ForwardedHeaders:KnownNetworks:0"] = "173.245.48.0/20",
            ["ForwardedHeaders:ForwardedForHeaderName"] = "CF-Connecting-IP"
        });

        var context = new DefaultHttpContext();
        context.Connection.RemoteIpAddress = IPAddress.Parse(connectionIp);
        context.Request.Headers[header] = value;
        var middleware = new ForwardedHeadersMiddleware(_ => Task.CompletedTask, NullLoggerFactory.Instance,
            Microsoft.Extensions.Options.Options.Create(options));
        await middleware.Invoke(context);
        return context.Connection.RemoteIpAddress;
    }

    [Fact]
    public async Task Client_Address_Header_Is_Used_From_A_Known_Network()
    {
        Assert.Equal(IPAddress.Parse("203.0.113.7"),
            await RemoteAddressAfterMiddleware("173.245.48.10", "CF-Connecting-IP", "203.0.113.7"));
    }

    [Fact]
    public async Task Client_Address_Header_Is_Ignored_From_An_Unknown_Address()
    {
        Assert.Equal(IPAddress.Parse("198.51.100.20"),
            await RemoteAddressAfterMiddleware("198.51.100.20", "CF-Connecting-IP", "203.0.113.7"));
    }
}
