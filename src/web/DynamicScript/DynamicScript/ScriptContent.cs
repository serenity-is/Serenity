using Microsoft.AspNetCore.WebUtilities;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;

namespace Serenity.Web;

/// <summary>
/// Default implementation of <see cref="IScriptContent"/>.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="ScriptContent"/> class.
/// </remarks>
/// <param name="content">The content bytes.</param>
/// <param name="time">The generation time.</param>
/// <param name="compressionLevel">The suggested compression level.</param>
/// <exception cref="ArgumentNullException"><paramref name="content"/> is <c>null</c>.</exception>
public class ScriptContent(byte[] content, DateTime time, CompressionLevel compressionLevel) : IScriptContent
{
    private readonly CompressionLevel compressionLevel = compressionLevel;
    private string? hash;
    private readonly byte[] content = content ?? throw new ArgumentNullException(nameof(content));
    // several requests may ask for a new content at the same time, and only one of them should compress it
    private readonly Lock compressionLock = new();
    private volatile byte[]? gzipContent;
    private volatile byte[]? brotliContent;

    /// <summary>
    /// Gets the script generation time.
    /// </summary>
    public DateTime Time { get; private set; } = time;

    /// <summary>
    /// Gets whether the content should be generated again after a while, e.g. as it could not be minified.
    /// </summary>
    internal bool IsTemporary { get; init; }

    /// <summary>
    /// Gets the script hash.
    /// </summary>
    public string Hash 
    { 
        get
        {
            if (hash == null)
            {
                byte[] result = MD5.HashData(content);
                hash = WebEncoders.Base64UrlEncode(result);
            }

            return hash;
        }
    }

    /// <inheritdoc/>
    public byte[] Content => content;

    /// <inheritdoc/>
    public bool CanCompress => compressionLevel != CompressionLevel.NoCompression;

    /// <inheritdoc/>
    public byte[] CompressedContent
    {
        get
        {
            if (!CanCompress)
                throw new InvalidOperationException("Script does not allow compression!");

            if (gzipContent == null)
                lock (compressionLock)
                    gzipContent ??= CompressGzip();

            return gzipContent;
        }
    }

    /// <inheritdoc/>
    public byte[] BrotliContent
    {
        get
        {
            if (!CanCompress)
                throw new InvalidOperationException("Script does not allow compression!");

            if (brotliContent == null)
                lock (compressionLock)
                    brotliContent ??= CompressBrotli();

            return brotliContent;
        }
    }

    private byte[] CompressGzip()
    {
        using var cs = new MemoryStream(content.Length);
        using (var gz = new GZipStream(cs, compressionLevel))
        {
            gz.Write(content, 0, content.Length);
            gz.Flush();
        }

        return cs.ToArray();
    }

    private byte[] CompressBrotli()
    {
        CompressionLevel brotliLevel;
        if (Environment.Version.Major >= 7)
        {
            // .NET 7 does not allow custom levels
            brotliLevel = compressionLevel switch
            {
                CompressionLevel.Optimal => CompressionLevel.Optimal,
                // CompressionLevel.SmallestSize is too slow with Brotli
                CompressionLevel.SmallestSize => CompressionLevel.Optimal, 
                _ => CompressionLevel.Fastest
            };
        }
        else
        {
            brotliLevel = compressionLevel switch
            {
                CompressionLevel.Optimal => (CompressionLevel)4,
                // level 5-9 almost same compression, and 10+ is much slower
                CompressionLevel.SmallestSize => (CompressionLevel)5,
                _ => (CompressionLevel)1
            };
        }

        using var cs = new MemoryStream(content.Length);
        using (var br = new BrotliStream(cs, brotliLevel))
        {
            br.Write(content, 0, content.Length);
            br.Flush();
        }

        return cs.ToArray();
    }
}