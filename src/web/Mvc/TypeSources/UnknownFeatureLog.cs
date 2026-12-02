using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Serenity.Web;

/// <summary>
/// Logs the feature keys that are not declared anywhere. The ones that are found while the services are
/// configured, when there is no logger yet, are logged as the application starts.
/// </summary>
/// <param name="disableUnknown">Whether the unknown features are disabled.</param>
internal sealed class UnknownFeatureLog(bool disableUnknown) : IHostedService
{
    private readonly object sync = new();
    private readonly List<string> pending = [];
    private ILogger? logger;

    public void Report(string featureKey)
    {
        lock (sync)
        {
            if (logger == null)
            {
                pending.Add(featureKey);
                return;
            }
        }

        Log(logger, featureKey);
    }

    public void SetLogger(ILogger? value)
    {
        if (value == null)
            return;

        string[] reported;
        lock (sync)
        {
            logger = value;
            reported = [.. pending];
            pending.Clear();
        }

        foreach (var featureKey in reported)
            Log(value, featureKey);
    }

    private void Log(ILogger target, string featureKey)
    {
        target.LogWarning("Feature key '{FeatureKey}' is not declared anywhere, so it is {Status}. " +
            "Declare it in a [FeatureKeySet] enum, pass it as a known feature, or set it " +
            "in the configuration.", featureKey,
            disableUnknown ? "disabled" : "enabled, but will be disabled when disableUnknown is true");
    }

    public Task StartAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
