using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.HttpOverrides;

namespace Serenity.Extensions;

/// <summary>
/// Settings for the ASP.NET Core forwarded headers middleware (<c>app.UseForwardedHeaders()</c>), applied to
/// <see cref="ForwardedHeadersOptions"/> by
/// <see cref="DependencyInjection.ForwardedHeadersServiceCollectionExtensions.AddForwardedHeadersSettings"/>.
/// </summary>
/// <remarks>
/// <para>The middleware only accepts the forwarded headers from known proxies, which are the loopback
/// addresses by default, e.g. a reverse proxy on the same machine. When the application is behind a CDN
/// (e.g. Cloudflare), a load balancer or a proxy on another machine, list their addresses in
/// <see cref="KnownProxies"/> or <see cref="KnownNetworks"/>, otherwise every visitor seems to come from
/// the address of the proxy, which affects e.g. the account rate limiter and the logs.</para>
/// <para>Only list addresses that you trust, as anyone else can send these headers too.</para>
/// </remarks>
[DefaultSectionKey(SectionKey)]
public class ForwardedHeadersSettings
{
    /// <summary>
    /// The default section key in appsettings.json
    /// </summary>
    public const string SectionKey = "ForwardedHeaders";

    /// <summary>
    /// The headers to process. Default is <c>XForwardedFor, XForwardedProto</c>.
    /// </summary>
    public ForwardedHeaders ForwardedHeaders { get; set; } = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;

    /// <summary>
    /// The IP addresses of the proxies to accept the forwarded headers from, e.g. <c>["10.0.0.4"]</c>, in addition
    /// to the loopback addresses.
    /// </summary>
    public string[]? KnownProxies { get; set; }

    /// <summary>
    /// The networks of the proxies to accept the forwarded headers from in CIDR notation, e.g. the published
    /// address ranges of a CDN like <c>["173.245.48.0/20", "2400:cb00::/32"]</c>, in addition to the loopback network.
    /// </summary>
    public string[]? KnownNetworks { get; set; }

    /// <summary>
    /// The header that holds the client IP address, if not the default <c>X-Forwarded-For</c>,
    /// e.g. <c>CF-Connecting-IP</c> for Cloudflare. It is only accepted from the known proxies and networks.
    /// </summary>
    public string? ForwardedForHeaderName { get; set; }

    /// <summary>
    /// The maximum number of proxy entries to process in the forwarded headers, if not the default of 1,
    /// e.g. 2 for a CDN in front of a load balancer.
    /// </summary>
    public int? ForwardLimit { get; set; }
}
