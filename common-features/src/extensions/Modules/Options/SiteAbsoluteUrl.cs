
using Microsoft.AspNetCore.HostFiltering;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Serenity.Extensions;

/// <summary>
/// Default implementation for <see cref="ISiteAbsoluteUrl"/>
/// </summary>
/// <param name="environmentSettings">The environment settings, which can have the URLs</param>
/// <param name="httpContextAccessor">The HTTP context accessor, for the URL of the current request</param>
/// <param name="hostFilteringOptions">The host filtering options, to know whether the host of a request can be trusted</param>
/// <param name="logger">The logger, which gets a warning when the host of a request that can't be trusted is used</param>
public class SiteAbsoluteUrl(
    IOptionsMonitor<EnvironmentSettings> environmentSettings,
    IHttpContextAccessor? httpContextAccessor = null,
    IOptionsMonitor<HostFilteringOptions>? hostFilteringOptions = null,
    ILogger<SiteAbsoluteUrl>? logger = null) : ISiteAbsoluteUrl
{
    private int warned;

    /// <summary>
    /// The HTTP context accessor used to resolve the current request's base URI.
    /// </summary>
    protected readonly IHttpContextAccessor? httpContextAccessor = httpContextAccessor;

    /// <summary>
    /// The environment settings used to resolve the internal and external URLs.
    /// </summary>
    protected readonly IOptionsMonitor<EnvironmentSettings> environmentSettings = environmentSettings ??
            throw new ArgumentNullException(nameof(environmentSettings));

    /// <summary>
    /// Tries to get the internal URL, falling back to the external URL when no internal URL is configured.
    /// </summary>
    protected virtual string? TryGetInternalUrl()
    {
        var url = environmentSettings.CurrentValue?.SiteInternalUrl;
        if (string.IsNullOrEmpty(url))
            return TryGetExternalUrl();

        return url;
    }

    /// <summary>
    /// Gets the internal URL of the web site, throwing if it cannot be determined.
    /// </summary>
    public virtual string GetInternalUrl()
    {
        var url = TryGetInternalUrl();

        if (string.IsNullOrEmpty(url))
            throw new InvalidOperationException("Can't determine the internal URL for the web site. " +
                "Please set one of EnvironmentSettings:SiteExternalUrl or " +
                "EnvironmentSettings:SiteInternalUrl in appsettings.json");

        return url;
    }

    /// <summary>
    /// Tries to get the external URL from the configured site external URL, or the current request if it is not set.
    /// </summary>
    /// <remarks>
    /// The host of a request is what its sender says it is, unless the application allows only some hosts. So the setting
    /// comes first, as otherwise anyone could have the links in an email, e.g. to reset a password, go to their own site.
    /// </remarks>
    protected virtual string? TryGetExternalUrl()
    {
        var url = environmentSettings.CurrentValue?.SiteExternalUrl.TrimToNull();
        if (url is not null)
            return url;

        var baseUri = httpContextAccessor?.HttpContext?.Request?.GetBaseUri();
        if (baseUri is null)
            return null;

        if (!baseUri.IsLoopback && AllowsAnyHost() && Interlocked.Exchange(ref warned, 1) == 0)
            logger?.LogWarning("The links in emails use the host of the current request, which its sender can choose. " +
                "Please set EnvironmentSettings:SiteExternalUrl to the public URL of the site, or AllowedHosts to its host names.");

        return baseUri.AbsoluteUri;
    }

    private bool AllowsAnyHost()
    {
        var allowed = hostFilteringOptions?.CurrentValue?.AllowedHosts;
        return allowed is null || allowed.Count == 0 || allowed.Contains("*");
    }

    /// <summary>
    /// Gets the external URL of the web site, throwing if it cannot be determined.
    /// </summary>
    public virtual string GetExternalUrl()
    {
        var url = TryGetExternalUrl();

        if (string.IsNullOrEmpty(url))
            throw new InvalidOperationException("Can't determine the public URL for the web site. " +
                "Please set one of EnvironmentSettings:SiteExternalUrl " +
                " in appsettings.json");

        return url;
    }
}