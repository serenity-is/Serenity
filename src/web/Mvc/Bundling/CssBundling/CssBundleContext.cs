namespace Serenity.Web;

/// <summary>
/// What is collected while the content of a CSS bundle is generated. There is one for each
/// call, as the content may be generated for several requests at the same time.
/// </summary>
/// <param name="embedded">The files that are already embedded, or null to embed them for each import.</param>
internal sealed class CssBundleContext(HashSet<string>? embedded)
{
    private readonly List<(string Statement, string? Layer)> topImports = [];

    /// <summary>
    /// Gets whether there are imports that are not embedded.
    /// </summary>
    public bool HasTopImports => topImports.Count > 0;

    /// <summary>
    /// Gets or sets whether the bundle already has the content of a file.
    /// </summary>
    public bool HasContent { get; set; }

    /// <summary>
    /// Returns true when the file should be embedded, which is the first time or always, based on the options.
    /// </summary>
    /// <param name="url">The address of the file.</param>
    /// <param name="condition">The condition of the import.</param>
    public bool ShouldEmbed(string url, string condition)
    {
        if (embedded == null)
            return true;

        // a conditional one is not needed after an unconditional one, but not the other way around
        return !embedded.Contains(url) &&
            embedded.Add(condition.Length == 0 ? url : url + " " + condition);
    }

    /// <summary>
    /// Creates a context for a file that is embedded in a block. The files
    /// in it don't count as embedded for the ones outside of the block.
    /// </summary>
    public CssBundleContext CreateForBlock()
    {
        return new(embedded == null ? null : new(embedded, embedded.Comparer));
    }

    /// <summary>
    /// Adds an import that can't be embedded. Browsers ignore an import that comes after
    /// a rule, so <see cref="MoveImportsToTop"/> moves it to the top of the bundle.
    /// </summary>
    /// <param name="url">The address, relative to the bundle.</param>
    /// <param name="condition">The text after the address.</param>
    /// <returns>The text that marks the place of the import.</returns>
    public string AddTopImport(string url, string condition)
    {
        var quote = url.Contains('"') ? "'" : "\"";
        var statement = "@import " + quote + url + quote + (condition.Length > 0 ? " " + condition : "") + ";";

        if (embedded != null && !embedded.Add(statement))
            return "";

        topImports.Add((statement, CssImportCondition.TryParse(condition)?.Layer));
        return GetMark(topImports.Count - 1);
    }

    private static string GetMark(int index)
    {
        return "\0" + index.ToString(CultureInfo.InvariantCulture) + "\0";
    }

    /// <summary>
    /// Moves the imports that are not embedded to the top.
    /// </summary>
    /// <param name="code">The code with the marks that <see cref="AddTopImport"/> has returned.</param>
    public string MoveImportsToTop(string code)
    {
        if (topImports.Count == 0)
            return code;

        var before = new StringBuilder();
        var pos = 0;
        for (var i = 0; i < topImports.Count; i++)
        {
            var mark = GetMark(i);
            var index = code.IndexOf(mark, pos, StringComparison.Ordinal);
            before.Append(code, pos, index - pos);
            if (!string.IsNullOrEmpty(topImports[i].Layer))
                before.Append("@layer ").Append(topImports[i].Layer).Append(';');
            code = code.Remove(index, mark.Length);
            pos = index;
        }

        var result = new StringBuilder();

        // layers have the order in which they first appear, so the ones that
        // came before the imports have to be named before them
        var layerNames = new CssScanner(before.ToString()).LayerNames;
        if (layerNames.Count > 0)
            result.Append("@layer ").AppendJoin(',', layerNames).Append(";\n");

        foreach (var (statement, _) in topImports)
            result.Append(statement).Append('\n');

        return result.Append(code).ToString();
    }
}
