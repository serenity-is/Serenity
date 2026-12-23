namespace Serenity.Web.EsBuild;

/// <summary>
/// Creates the CLI when it is first needed. A failure, e.g. of the download on a server without access to the internet,
/// is remembered for some minutes, as otherwise each file of the bundles would wait for the same failure.
/// </summary>
/// <param name="factory">Creates the CLI</param>
/// <param name="timeProvider">Time provider</param>
internal class EsBuildCLISource(Func<IEsBuildCLI> factory, TimeProvider? timeProvider = null)
{
    /// <summary>
    /// The time after which the CLI is created again if it failed.
    /// </summary>
    internal static readonly TimeSpan RetryAfter = TimeSpan.FromMinutes(5);

    private readonly Func<IEsBuildCLI> factory = factory;
    private readonly TimeProvider timeProvider = timeProvider ?? TimeProvider.System;
    private readonly Lock sync = new();
    private volatile IEsBuildCLI? cli;
    private long? failedAt;

    /// <summary>
    /// Gets the CLI, or null if it could not be created a short time ago. The failure itself is thrown only once.
    /// </summary>
    public IEsBuildCLI? Get()
    {
        if (cli is { } existing)
            return existing;

        // the others wait for the first one, instead of starting the same work
        lock (sync)
        {
            if (cli is not null)
                return cli;

            if (failedAt is { } timestamp && timeProvider.GetElapsedTime(timestamp) < RetryAfter)
                return null;

            try
            {
                failedAt = null;
                return cli = factory();
            }
            catch
            {
                failedAt = timeProvider.GetTimestamp();
                throw;
            }
        }
    }
}
