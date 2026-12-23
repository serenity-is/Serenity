namespace Serenity.Web;

/// <summary>
/// The part of an <c>@import</c> statement after its address, e.g. <c>layer(base) supports(display: grid) print</c>.
/// </summary>
/// <param name="layer">The layer name, empty for a layer without a name, or null if there is no layer.</param>
/// <param name="supports">The content of <c>supports()</c>, or null.</param>
/// <param name="media">The media query list, or null.</param>
internal sealed partial class CssImportCondition(string? layer, string? supports, string? media)
{
    /// <summary>
    /// Gets the layer name, empty for a layer without a name, or null if there is no layer.
    /// </summary>
    public string? Layer => layer;

    /// <summary>
    /// Gets whether the import is unconditional.
    /// </summary>
    public bool IsEmpty => layer == null && supports == null && media == null;

    /// <summary>
    /// Parses the condition of an import.
    /// </summary>
    /// <param name="text">The text between the address and the semicolon.</param>
    /// <returns>The condition, or null if it has something that isn't known.</returns>
    public static CssImportCondition? TryParse(string text)
    {
        text = CommentRegex().Replace(text, " ").Trim();

        string? layer = null;
        if (text.StartsWith("layer(", StringComparison.OrdinalIgnoreCase))
        {
            var end = FindEnd(text, 5);
            if (end < 0)
                return null;

            layer = text[6..end].Trim();
            if (!CssScanner.IsLayerName(layer))
                return null;

            text = text[(end + 1)..].TrimStart();
        }
        else if (text.StartsWith("layer", StringComparison.OrdinalIgnoreCase) &&
            (text.Length == 5 || char.IsWhiteSpace(text[5])))
        {
            layer = "";
            text = text[5..].TrimStart();
        }

        string? supports = null;
        if (text.StartsWith("supports(", StringComparison.OrdinalIgnoreCase))
        {
            var end = FindEnd(text, 8);
            if (end < 0)
                return null;

            supports = text[9..end].Trim();
            if (supports.Length == 0)
                return null;

            text = text[(end + 1)..].TrimStart();
        }

        if (text.Length == 0)
            return new(layer, supports, null);

        return IsMediaQueryList(text) ? new(layer, supports, text) : null;
    }

    /// <summary>
    /// Puts the content of the imported file in blocks with the same condition.
    /// </summary>
    /// <param name="code">The content.</param>
    public string Wrap(string code)
    {
        if (layer != null)
            code = "@layer" + (layer.Length > 0 ? " " + layer : "") + "{\n" + code + "\n}";

        if (supports != null)
            code = "@supports (" + supports + "){\n" + code + "\n}";

        if (media != null)
            code = "@media " + media + "{\n" + code + "\n}";

        return code;
    }

    private static bool IsMediaQueryList(string text)
    {
        for (var i = 0; i < text.Length; i++)
        {
            if (text[i] == ')')
                return false;

            if (text[i] != '(')
                continue;

            // another function than the ones above, e.g. a kind of condition that was added later
            if (i > 0 && !char.IsWhiteSpace(text[i - 1]) && text[i - 1] != ',')
                return false;

            i = FindEnd(text, i);
            if (i < 0)
                return false;
        }

        return true;
    }

    private static int FindEnd(string text, int open)
    {
        var depth = 0;
        for (var i = open; i < text.Length; i++)
        {
            if (text[i] == '(')
                depth++;
            else if (text[i] == ')' && --depth == 0)
                return i;
            else if (text[i] is '"' or '\'')
            {
                i = text.IndexOf(text[i], i + 1);
                if (i < 0)
                    return -1;
            }
        }

        return -1;
    }

    [GeneratedRegex(@"/\*(?:[^*]|\*(?!/))*\*/", RegexOptions.None, matchTimeoutMilliseconds: 5000)]
    private static partial Regex CommentRegex();
}
