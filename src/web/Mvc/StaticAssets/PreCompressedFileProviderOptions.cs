namespace Serenity.Web;

/// <summary>
/// Options for the <see cref="PreCompressedFileProvider"/>.
/// </summary>
public class PreCompressedFileProviderOptions
{
    /// <summary>
    /// Gets or sets the file extensions that should be served pre-compressed.
    /// </summary>
    public HashSet<string>? Extensions { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether Brotli compressed files should be served. Default is <c>true</c>.
    /// </summary>
    public bool Brotli { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether Gzip compressed files should be served. Default is <c>true</c>.
    /// </summary>
    public bool Gzip { get; set; } = true;
}
