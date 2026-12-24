using Microsoft.AspNetCore.HostFiltering;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Serenity.Extensions;

/// <summary>
/// Logs a warning, or stops the start with <see cref="EnvironmentSettings.RequireSiteUrl"/>, when a production site starts without its public URL, for which <see cref="SiteAbsoluteUrl"/> then has to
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
        {
            const string message = "The public URL of the site is not known, which the links in its emails and its reports need. " +
                "Please set EnvironmentSettings:SiteExternalUrl to it, or AllowedHosts to the host names of the site.";

            if (environmentSettings.CurrentValue?.RequireSiteUrl == true)
                throw new InvalidOperationException(message + " To start without it, set EnvironmentSettings:RequireSiteUrl to false.");

            logger.LogWarning(message);
        }

        return Task.CompletedTask;
    }

    /// <inheritdoc/>
    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
