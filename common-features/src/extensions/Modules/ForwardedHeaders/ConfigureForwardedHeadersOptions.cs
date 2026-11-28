using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.HttpOverrides;
using System.Net;

namespace Serenity.Extensions;

/// <summary>
/// Applies <see cref="ForwardedHeadersSettings"/> to <see cref="ForwardedHeadersOptions"/>.
/// </summary>
/// <param name="settings">The settings</param>
public class ConfigureForwardedHeadersOptions(IOptions<ForwardedHeadersSettings> settings) : IConfigureOptions<ForwardedHeadersOptions>
{
    private readonly IOptions<ForwardedHeadersSettings> settings = settings ?? throw new ArgumentNullException(nameof(settings));

    /// <inheritdoc/>
    public void Configure(ForwardedHeadersOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        var value = settings.Value;
        options.ForwardedHeaders = value.ForwardedHeaders;

        foreach (var proxy in value.KnownProxies ?? [])
        {
            if (string.IsNullOrWhiteSpace(proxy))
                continue;

            if (!IPAddress.TryParse(proxy.Trim(), out var address))
                throw new InvalidOperationException($"Invalid IP address '{proxy}' in " +
                    $"{ForwardedHeadersSettings.SectionKey}:{nameof(ForwardedHeadersSettings.KnownProxies)}!");

            options.KnownProxies.Add(address);
        }

        foreach (var network in value.KnownNetworks ?? [])
        {
            if (string.IsNullOrWhiteSpace(network))
                continue;

            if (!System.Net.IPNetwork.TryParse(network.Trim(), out var parsed))
                throw new InvalidOperationException($"Invalid network '{network}' in " +
                    $"{ForwardedHeadersSettings.SectionKey}:{nameof(ForwardedHeadersSettings.KnownNetworks)}, " +
                    "expected CIDR notation like 10.0.0.0/8!");

            options.KnownIPNetworks.Add(parsed);
        }

        if (!string.IsNullOrWhiteSpace(value.ForwardedForHeaderName))
            options.ForwardedForHeaderName = value.ForwardedForHeaderName.Trim();

        if (value.ForwardLimit is int limit)
        {
            if (limit < 1)
                throw new InvalidOperationException($"{ForwardedHeadersSettings.SectionKey}:" +
                    $"{nameof(ForwardedHeadersSettings.ForwardLimit)} must be a positive number!");

            options.ForwardLimit = limit;
        }
    }
}
