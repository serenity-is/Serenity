namespace Serenity.Extensions;

/// <summary>
/// Settings for ClamAV
/// </summary>
[DefaultSectionKey(SectionKey)]
public class ClamAVSettings
{
    /// <summary>
    /// Default section key for ClamAV
    /// </summary>
    public const string SectionKey = "ClamAV";

    /// <summary>
    /// If ClamAV scanning is enabled
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// Host to connect to, default is localhost
    /// </summary>
    public string Host { get; set; } = "localhost";

    /// <summary>
    /// Port to connect to, default is 3310
    /// </summary>
    public int Port { get; set; } = 3310;

    /// <summary>
    /// The largest file to scan in bytes, default is 100 MB. A larger file is refused. The StreamMaxLength setting of
    /// the ClamAV server, which is also 100 MB by default, has to be at least the same.
    /// </summary>
    public long MaxStreamSize { get; set; } = 100 * 1024 * 1024;

    /// <summary>
    /// How many seconds a scan can take, default is 60. A file whose scan takes longer is refused. Zero or less is no limit.
    /// </summary>
    public int TimeoutSeconds { get; set; } = 60;
}