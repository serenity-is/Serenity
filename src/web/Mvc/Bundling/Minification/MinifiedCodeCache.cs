using System.Runtime.InteropServices;
using System.Security.Cryptography;

namespace Serenity.Web;

/// <summary>
/// Keeps the minified code of the static files in bundles, so that a file is only minified once for all bundles and
/// all users, even when the rest of the bundle depends on the permissions of the user. There is one item for each
/// file, and it is only used while the source is the same.
/// </summary>
internal sealed class MinifiedCodeCache
{
    private sealed class Item
    {
        public byte[]? SourceHash;
        public byte[]? Minified;
    }

    private readonly ConcurrentDictionary<string, Item> items = new(StringComparer.Ordinal);

    /// <summary>
    /// Gets the minified code of a file.
    /// </summary>
    /// <param name="key">The key that identifies the file.</param>
    /// <param name="source">The current source.</param>
    /// <param name="minify">Minifies the source, and returns null if it can't, in which case nothing is kept.</param>
    /// <returns>The minified code, or the source if it can't be minified.</returns>
    public string GetOrMinify(string key, string source, Func<string, string?> minify)
    {
        var sourceHash = SHA256.HashData(MemoryMarshal.AsBytes(source.AsSpan()));
        var item = items.GetOrAdd(key, _ => new());

        // the other requests that need the same file wait for the one that minifies it
        lock (item)
        {
            if (item.Minified != null &&
                item.SourceHash.AsSpan().SequenceEqual(sourceHash))
                return Encoding.UTF8.GetString(item.Minified);

            var minified = minify(source);
            if (minified == null)
                return source;

            item.SourceHash = sourceHash;
            item.Minified = Encoding.UTF8.GetBytes(minified);
            return minified;
        }
    }
}
