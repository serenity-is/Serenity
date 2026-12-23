namespace Serenity.Web;

/// <summary>
/// Reads through a stylesheet to find the names of its layers, and whether it can be put in a block. It is not
/// a parser, it only knows the comments, strings, addresses and blocks.
/// </summary>
internal sealed class CssScanner
{
    private readonly string css;
    private readonly List<string> layerNames = [];
    private readonly Stack<(char Close, string? Layer)> blocks = new();
    private int pos;

    /// <summary>
    /// Initializes a new instance and reads the stylesheet.
    /// </summary>
    /// <param name="css">The stylesheet.</param>
    public CssScanner(string css)
    {
        this.css = css;
        Scan();
    }

    /// <summary>
    /// Gets the full names of the layers in the order they first appear, as this determines their priority.
    /// </summary>
    public IReadOnlyList<string> LayerNames => layerNames;

    /// <summary>
    /// Gets whether the stylesheet has the same meaning in a block, so it has no block, comment or string
    /// without an end, and no rule that is only allowed at the top.
    /// </summary>
    public bool CanBeWrapped { get; private set; } = true;

    /// <summary>
    /// Returns true for a valid layer name, e.g. <c>base</c> or <c>base.forms</c>.
    /// </summary>
    /// <param name="name">The name.</param>
    public static bool IsLayerName(string name)
    {
        return name.Length > 0 && name.Split('.').All(part =>
            part.Length > 0 && !char.IsAsciiDigit(part[0]) && part.All(IsNameChar));
    }

    private static bool IsNameChar(char c)
    {
        return char.IsAsciiLetterOrDigit(c) || c == '-' || c == '_' || c >= 0x80;
    }

    private void Scan()
    {
        string? blockLayer = null;
        var isLayerBlock = false;

        while (pos < css.Length)
        {
            var c = css[pos];
            switch (c)
            {
                case '\\':
                    pos += 2;
                    break;

                case '/' when pos + 1 < css.Length && css[pos + 1] == '*':
                    SkipTo("*/", pos + 2);
                    break;

                case '"' or '\'':
                    SkipString(c);
                    break;

                case 'u' or 'U' when IsUnquotedUrl():
                    SkipUrl();
                    break;

                case '(':
                    blocks.Push((')', CurrentLayer));
                    pos++;
                    break;

                case '[':
                    blocks.Push((']', CurrentLayer));
                    pos++;
                    break;

                case '{':
                    blocks.Push(('}', isLayerBlock ? blockLayer : CurrentLayer));
                    isLayerBlock = false;
                    pos++;
                    break;

                case ')' or ']' or '}':
                    if (blocks.TryPeek(out var block) && block.Close == c)
                        blocks.Pop();
                    else
                        CanBeWrapped = false;
                    pos++;
                    break;

                case '@':
                    pos++;
                    var name = ReadName();
                    if (name.Equals("namespace", StringComparison.OrdinalIgnoreCase))
                        CanBeWrapped = false;
                    else if (name.Equals("layer", StringComparison.OrdinalIgnoreCase))
                        isLayerBlock = ReadLayer(out blockLayer);
                    break;

                default:
                    pos++;
                    break;
            }
        }

        if (blocks.Count > 0)
            CanBeWrapped = false;
    }

    /// <summary>
    /// The full name of the layer at the current position, which is empty outside of a
    /// layer, and null in a layer that can't be referred to as it has no name.
    /// </summary>
    private string? CurrentLayer => blocks.TryPeek(out var block) ? block.Layer : "";

    private string ReadName()
    {
        var start = pos;
        while (pos < css.Length && IsNameChar(css[pos]))
            pos++;
        return css[start..pos];
    }

    private bool ReadLayer(out string? blockLayer)
    {
        var prelude = new StringBuilder();
        while (pos < css.Length && css[pos] is not ('{' or '}' or ';'))
        {
            if (css[pos] == '/' && pos + 1 < css.Length && css[pos + 1] == '*')
                SkipTo("*/", pos + 2);
            else
                prelude.Append(css[pos++]);
        }

        blockLayer = null;
        var parent = CurrentLayer;
        foreach (var part in prelude.ToString().Split(','))
        {
            var name = part.Trim();
            blockLayer = null;
            if (parent == null || !IsLayerName(name))
                continue;

            blockLayer = parent.Length == 0 ? name : parent + "." + name;
            if (!layerNames.Contains(blockLayer))
                layerNames.Add(blockLayer);
        }

        return pos < css.Length && css[pos] == '{';
    }

    private void SkipTo(string end, int start)
    {
        var index = css.IndexOf(end, start, StringComparison.Ordinal);
        if (index < 0)
        {
            CanBeWrapped = false;
            pos = css.Length;
        }
        else
            pos = index + end.Length;
    }

    private void SkipString(char quote)
    {
        pos++;
        while (pos < css.Length)
        {
            var c = css[pos];
            if (c == '\\')
                pos += string.CompareOrdinal(css, pos + 1, "\r\n", 0, 2) == 0 ? 3 : 2;
            else if (c == '\n')
                break;
            else
            {
                pos++;
                if (c == quote)
                    return;
            }
        }

        CanBeWrapped = false;
    }

    private bool IsUnquotedUrl()
    {
        if (pos > 0 && IsNameChar(css[pos - 1]) ||
            string.Compare(css, pos, "url(", 0, 4, StringComparison.OrdinalIgnoreCase) != 0)
            return false;

        var next = pos + 4;
        while (next < css.Length && char.IsWhiteSpace(css[next]))
            next++;

        return next >= css.Length || css[next] is not ('"' or '\'');
    }

    private void SkipUrl()
    {
        pos += 4;
        while (pos < css.Length)
        {
            var c = css[pos];
            pos += c == '\\' ? 2 : 1;
            if (c == ')')
                return;
        }

        CanBeWrapped = false;
    }
}
