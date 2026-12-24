using Microsoft.AspNetCore.HostFiltering;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Serenity.Extensions;

/// <summary>
/// Logs a warning when a production site starts without its public URL, for which <see cref="SiteAbsoluteUrl"/> then has to
/// use the host of the current request: neither <see cref="EnvironmentSettings.SiteExternalUrl"/> is set, nor does
/// AllowedHosts have the host names of the site.
/// </summary>
/// <param name="siteAbsoluteUrl">The service that gives the URLs. One of the application isn't checked.</param>
/// <param name="environmentSettings">The environment settings, which can have the URL.</param>
/// <param name="environment">The environment. Only production is checked.</param>
/// <param name="logger">The logger.</param>
/// <param name="hostFilteringOptions">The host filtering options, with the allowed hosts.</param>
public class SiteUrlStartupCheck(ISiteAbsoluteUrl siteAbsoluteUrl, IOptionsMonitor<EnvironmentSettings> environmentSettings,
    IHostEnvironment environment, ILogger<SiteUrlStartupCheck> logger,
    IOptionsMonitor<HostFilteringOptions>? hostFilteringOptions = null) : IHostedService
{
    /// <inheritdoc/>
    public Task StartAsync(CancellationToken cancellationToken)
    {
        if (environment.IsProduction() &&
            siteAbsoluteUrl is SiteAbsoluteUrl &&
            string.IsNullOrWhiteSpace(environmentSettings.CurrentValue?.SiteExternalUrl) &&
            SiteAbsoluteUrl.AllowsAnyHost(hostFilteringOptions))
            logger.LogWarning("The public URL of the site is not known, which the links in its emails and its reports need. " +
                "Please set EnvironmentSettings:SiteExternalUrl to it, or AllowedHosts to the host names of the site.");

        return Task.CompletedTask;
    }

    /// <inheritdoc/>
    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
