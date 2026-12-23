using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Primitives;

namespace Serenity.Web;

/// <summary>
/// A file provider that serves the pre-compressed (.br or .gz) variant of a file, which a publish creates, to the
/// browsers that accept it
/// </summary>
/// <param name="provider">The provider of the files, e.g. IWebHostEnvironment.WebRootFileProvider</param>
/// <param name="httpContextAccessor">HTTP context accessor</param>
/// <param name="opt">Options</param>
public class PreCompressedFileProvider(IFileProvider provider, IHttpContextAccessor httpContextAccessor, PreCompressedFileProviderOptions? opt = null) : IFileProvider
{
    private readonly HashSet<string> extensions = opt?.Extensions ?? new(StringComparer.OrdinalIgnoreCase)
    {
        ".js",
        ".css",
        ".svg",
        ".json"
    };

    private readonly bool useBrotli = opt?.Brotli ?? true;
    private readonly bool useGzip = opt?.Gzip ?? true;

    /// <summary>
    /// Gets the directory contents from the underlying provider.
    /// </summary>
    /// <param name="subpath">The path of the directory.</param>
    /// <returns>The directory contents.</returns>
    public IDirectoryContents GetDirectoryContents(string subpath)
    {
        return provider.GetDirectoryContents(subpath);
    }

    /// <summary>
    /// Gets the file info for the given path, returning the pre-compressed
    /// (.br or .gz) variant when the client supports it and it is up to date.
    /// </summary>
    /// <param name="subpath">The path of the file.</param>
    /// <returns>The file info, possibly for a pre-compressed variant.</returns>
    public IFileInfo GetFileInfo(string subpath)
    {
        var fileInfo = provider.GetFileInfo(subpath);

        var context = httpContextAccessor?.HttpContext;
        if (context != null && fileInfo.Exists && (useBrotli || useGzip) && !string.IsNullOrEmpty(subpath))
        {
            var ext = System.IO.Path.GetExtension(subpath);
            if (ext != null && extensions.Contains(ext))
            {
                var brotliFile = useBrotli ? GetUpToDateVariant(subpath + ".br", fileInfo) : null;
                var gzipFile = useGzip ? GetUpToDateVariant(subpath + ".gz", fileInfo) : null;

                if (brotliFile != null || gzipFile != null)
                {
                    // the response depends on Accept-Encoding whenever a compressed variant exists,
                    // even if the uncompressed file is served, so that caches / CDNs don't mix them up
                    var responseHeaders = context.Response.Headers;
                    if (!responseHeaders.Vary.Any(x => x?.Contains("Accept-Encoding", StringComparison.OrdinalIgnoreCase) == true))
                        responseHeaders.Vary = StringValues.Concat(responseHeaders.Vary, "Accept-Encoding");

                    var acceptEncoding = context.Request.Headers.AcceptEncoding;

                    if (brotliFile != null && AcceptsEncoding(acceptEncoding, "br"))
                    {
                        responseHeaders.ContentEncoding = "br";
                        return brotliFile;
                    }

                    if (gzipFile != null && AcceptsEncoding(acceptEncoding, "gzip"))
                    {
                        responseHeaders.ContentEncoding = "gzip";
                        return gzipFile;
                    }
                }
            }
        }

        return fileInfo;
    }

    private IFileInfo? GetUpToDateVariant(string variantPath, IFileInfo original)
    {
        var variant = provider.GetFileInfo(variantPath);
        return variant.Exists && variant.LastModified >= original.LastModified ? variant : null;
    }

    private static bool AcceptsEncoding(StringValues acceptEncoding, string encoding)
    {
        return acceptEncoding.Any(x => x?.Contains(encoding, StringComparison.Ordinal) == true);
    }

    /// <summary>
    /// Watches for changes to the given filter using the underlying provider.
    /// </summary>
    /// <param name="filter">The filter to watch.</param>
    /// <returns>A change token for the filter.</returns>
    public IChangeToken Watch(string filter)
    {
        return provider.Watch(filter);
    }
}
