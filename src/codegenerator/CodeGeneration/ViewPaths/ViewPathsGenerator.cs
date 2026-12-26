namespace Serenity.CodeGeneration;

public class ViewPathsGenerator(IFileSystem fileSystem,
    string[] stripViewPaths)
{
    private readonly IFileSystem fileSystem = fileSystem ?? throw new ArgumentNullException(nameof(fileSystem));

    /// <summary>
    /// Gets or sets a value indicating whether to omit XML doc comments
    /// from the generated code (used by tests that don't care about comments).
    /// </summary>
    public bool OmitComments { get; set; }

    string GetStrippedName(string s)
    {
        var name = fileSystem.ChangeExtension(s, null).Replace('\\', '/');
        foreach (var strip in stripViewPaths)
        {
            if (name.StartsWith(strip, StringComparison.OrdinalIgnoreCase))
                return name[strip.Length..];
        }

        return name;
    }

    static bool IsSpecialView(string name)
    {
        return name.StartsWith("App_Code/", StringComparison.OrdinalIgnoreCase) ||
            name.EndsWith("_ViewStart", StringComparison.OrdinalIgnoreCase) ||
            name.EndsWith("_ViewImports", StringComparison.OrdinalIgnoreCase);
    }

    public void GenerateViews(CodeWriter cw, IEnumerable<string> files, string modifiers = "public")
    {
        files = [.. files.OrderBy(GetStrippedName, StringComparer.InvariantCulture)];

        var isPublic = modifiers == "public";
        var emitComments = isPublic && !OmitComments;

        if (emitComments)
            cw.IndentedLine("/// <summary>Provides paths to view files.</summary>");
        cw.IndentedLine($"{modifiers} static partial class Views");
        cw.InBrace(() =>
        {
            var last = Array.Empty<string>();
            var processed = new HashSet<string>(StringComparer.InvariantCultureIgnoreCase);
            var constantNames = new PathConstantNames("Views", files.Select(GetStrippedName).Where(x => !IsSpecialView(x)));

            foreach (var file in files)
            {
                var name = GetStrippedName(file);
                if (IsSpecialView(name) ||
                    processed.Contains(name))
                    continue;

                processed.Add(name);
                var parts = constantNames.GetUniqueParts(name);

                bool needLine = false;

                for (var i = last.Length; i > parts.Length; i--)
                {
                    var close = (i > 2 ? new string(' ', (i - 2) * 4) : "") + "}";
                    cw.IndentedLine(close);
                    needLine = true;
                }

                var x = Math.Min(last.Length, parts.Length) - 2;

                for (var i = 0; i <= x; i++)
                {
                    if (last[i] == parts[i])
                        continue;

                    while (x >= i)
                    {
                        x--;
                        var close = new string(' ', (x + 1) * 4) + "}";
                        cw.IndentedLine(close);
                        needLine = true;
                    }

                    break;
                }

                for (var i = Math.Max(x + 1, 0); i < parts.Length - 1; i++)
                {
                    if (needLine)
                    {
                        cw.AppendLine();
                        needLine = false;
                    }

                    var indent = new string(' ', i * 4);
                    var u = parts[i];
                    if (emitComments)
                        cw.IndentedLine(indent + $"/// <summary>Provides view paths in the <c>{string.Join("/", parts[..(i + 1)])}</c> folder.</summary>");
                    cw.IndentedLine(indent + "public static partial class " + u.Replace(".", "_"));
                    cw.IndentedLine(indent + "{");
                }

                var n = parts[^1];

                if (needLine)
                {
                    cw.AppendLine();
                    needLine = false;
                }

                if (emitComments)
                    cw.IndentedLine(new string(' ', (parts.Length - 1) * 4) + $"/// <summary>The path to the <c>{name.Split('/')[^1]}</c> view.</summary>");
                cw.Indented(parts.Length > 1 ? new string(' ', (parts.Length - 1) * 4) : "");
                cw.AppendLine("public const string " + CSharpSyntaxRules.EscapeIfKeyword(n) + " = \"~/" +
                    file.Replace('\\', '/') + "\";");

                last = parts;
            }

            for (var i = last.Length - 1; i > 0; i--)
            {
                cw.IndentedLine(i > 1 ? new string(' ', (i - 1) * 4) + "}" : "}");
            }
        });
    }
}