using Microsoft.Extensions.Primitives;
using Microsoft.Net.Http.Headers;

namespace Serenity.Web;

/// <summary>
/// Reads the Accept-Encoding header.
/// </summary>
internal static class AcceptEncodingHelper
{
    /// <summary>
    /// Selects the encoding of a response, which is the one that the client prefers, and the first one of
    /// <paramref name="available"/> when it has no preference.
    /// </summary>
    /// <param name="acceptEncoding">The values of the Accept-Encoding header.</param>
    /// <param name="available">The encodings that are available, in the order of preference of the server.</param>
    /// <returns>The encoding, or null if the client accepts none of them.</returns>
    public static string? Select(StringValues acceptEncoding, params ReadOnlySpan<string> available)
    {
        if (acceptEncoding.Count == 0 ||
            !StringWithQualityHeaderValue.TryParseList(acceptEncoding.ToArray()!, out var accepted))
            return null;

        string? selected = null;
        double selectedQuality = 0;
        foreach (var encoding in available)
        {
            var quality = GetQuality(accepted, encoding);
            if (quality > selectedQuality)
            {
                selected = encoding;
                selectedQuality = quality;
            }
        }

        return selected;
    }

    private static double GetQuality(IList<StringWithQualityHeaderValue> accepted, string encoding)
    {
        double any = 0;
        foreach (var item in accepted)
        {
            if (item.Value.Equals(encoding, StringComparison.OrdinalIgnoreCase))
                return item.Quality ?? 1;

            // for the ones that are not listed
            if (item.Value.Equals("*", StringComparison.Ordinal))
                any = item.Quality ?? 1;
        }

        return any;
    }

    /// <summary>
    /// Adds Accept-Encoding to the Vary header, so that caches / CDNs don't mix up the encodings.
    /// </summary>
    /// <param name="vary">The current values of the Vary header.</param>
    /// <returns>The new values.</returns>
    public static StringValues AddToVary(StringValues vary)
    {
        return vary.Any(x => x?.Contains("Accept-Encoding", StringComparison.OrdinalIgnoreCase) == true) ?
            vary : StringValues.Concat(vary, "Accept-Encoding");
    }
}
