using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Serenity.Web;

/// <summary>
/// Default implementation of <see cref="ICssBundleBuilder"/>.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="CssBundleBuilder"/> class.
/// </remarks>
/// <param name="options">The CSS bundling options.</param>
/// <param name="scriptManager">The dynamic script manager.</param>
/// <param name="cssMinifier">The CSS minifier.</param>
/// <param name="hostEnvironment">The web host environment.</param>
/// <param name="logger">The logger.</param>
/// <exception cref="ArgumentNullException">One of the required arguments is <c>null</c>.</exception>
public partial class CssBundleBuilder(IOptions<CssBundlingOptions> options,
    IDynamicScriptManager scriptManager,
    ICssMinifier cssMinifier,
    IWebHostEnvironment hostEnvironment,
    ILogger<CssBundleBuilder>? logger = null) : ICssBundleBuilder
{
    private const string errorLines = "\r\n/*\r\n!!!ERROR: {0}!!!\r\n*/\r\n";

    private readonly IDynamicScriptManager scriptManager = scriptManager ?? throw new ArgumentNullException(nameof(scriptManager));
    private readonly ICssMinifier cssMinifier = cssMinifier ?? throw new ArgumentNullException(nameof(cssMinifier));
    private readonly IWebHostEnvironment hostEnvironment = hostEnvironment ?? throw new ArgumentNullException(nameof(hostEnvironment));
    private readonly ILogger<CssBundleBuilder>? logger = logger;
    private readonly CssBundlingOptions options = (options ?? throw new ArgumentNullException(nameof(options))).Value;
    private readonly MinifiedCodeCache minifiedCode = new();

    [ThreadStatic]
    private static HashSet<string>? recursionCheck;

    /// <inheritdoc/>
    public DynamicScript BuildBundle(string rootPrefix, IEnumerable<string> sourceFiles)
    {
        ArgumentNullException.ThrowIfNull(sourceFiles);

        rootPrefix ??= "";

        // a site that doesn't use bundling doesn't need the minifier, so it isn't downloaded either
        bool minimize = options.Enabled == true && options.Minimize == true;
        bool processImports = options.ProcessImports != false;
        bool dedupImports = options.DedupImports == true;
        var noMinimize = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (options.NoMinimize != null)
            noMinimize.AddRange(options.NoMinimize);

        var bundleParts = new List<ConcatenatedScriptPart>();
        var parts = new List<ConcatenatedScriptPart>();
        var loaders = new List<Func<CssBundleContext, string>>();

        void addPart(Func<CssBundleContext, string> loader, Func<bool>? hasPermission = null, Func<string?>? getCacheSuffix = null)
        {
            loaders.Add(loader);
            parts.Add(new ConcatenatedScriptPart(() => loader(new(null)), hasPermission, getCacheSuffix));
        }

        foreach (var sourceFile in sourceFiles)
        {
            if (string.IsNullOrEmpty(sourceFile))
                continue;

            if (sourceFile.StartsWith("dynamic://", StringComparison.OrdinalIgnoreCase))
            {
                var scriptName = sourceFile[10..];
                addPart(
                    context => LoadDynamicScript(scriptName, minimize, rootPrefix, processImports, context),
                    () => WithRecursionCheck(scriptName, () => scriptManager.HasScriptPermission(scriptName)),
                    () => WithRecursionCheck(scriptName, () => scriptManager.GetScriptCacheSuffix(scriptName)));
                continue;
            }

            string sourceUrl = BundleUtils.ExpandVersionVariable(hostEnvironment.WebRootFileProvider, sourceFile);
            if (!sourceUrl.StartsWith("~/", StringComparison.Ordinal))
                continue;

            var sourcePath = sourceUrl[2..];

            addPart(context =>
            {
                var stack = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { sourceUrl };
                return LoadCssFile(sourcePath, sourceUrl, minimize,
                    options.UseMinCSS == true, rootPrefix,
                    processImports, noMinimize, context, stack);
            });
        }

        if (parts.Count > 0)
        {
            // parts are combined in a single part to dedup imports, while the cache suffix
            // is determined by a concatenated script of them, e.g. by accessible dynamic parts
            var partsSuffix = new ConcatenatedScript(parts);

            bundleParts.Add(new ConcatenatedScriptPart(() =>
            {
                // it is not shared by the calls, as they may be at the same time for different users
                var context = new CssBundleContext(dedupImports ? NewHashSet() : null);

                var sb = new StringBuilder();
                for (var i = 0; i < parts.Count; i++)
                {
                    var hasPermission = parts[i].HasPermission;
                    if (hasPermission is not null && !hasPermission())
                        continue;

                    if (sb.Length > 0)
                        sb.Append("\n\n");

                    sb.Append(loaders[i](context));
                    context.HasContent = true;
                }

                return context.MoveImportsToTop(sb.ToString());
            }, getCacheSuffix: () => partsSuffix.CacheSuffix));
        }

        return new ConcatenatedScript(bundleParts, "\n\n")
        {
            Permission = SpecialPermissionKeys.Public
        };
    }

    private static T WithRecursionCheck<T>(string scriptName, Func<T> action)
    {
        if (recursionCheck != null)
        {
            if (recursionCheck.Contains(scriptName) || recursionCheck.Count > 100)
                throw new InvalidOperationException(string.Format(CultureInfo.CurrentCulture,
                    "Caught infinite recursion with dynamic scripts '{0}'!",
                        string.Join(", ", recursionCheck)));
        }
        else
            recursionCheck = NewHashSet();

        recursionCheck.Add(scriptName);
        try
        {
            return action();
        }
        finally
        {
            recursionCheck.Remove(scriptName);
        }
    }

    private static HashSet<string> NewHashSet()
    {
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        return set;
    }

    private string LoadDynamicScript(string scriptName, bool minimize, string rootPrefix,
        bool processImports, CssBundleContext context)
    {
        if (recursionCheck != null)
        {
            if (recursionCheck.Contains(scriptName) || recursionCheck.Count > 100)
                return string.Format(CultureInfo.CurrentCulture, errorLines,
                    string.Format(CultureInfo.CurrentCulture, "Caught infinite recursion with dynamic scripts '{0}'!",
                        string.Join(", ", recursionCheck)));
        }
        else
            recursionCheck = new(StringComparer.OrdinalIgnoreCase);

        recursionCheck.Add(scriptName);
        try
        {
            var code = scriptManager.GetScriptText(scriptName);
            if (code == null)
                return string.Format(CultureInfo.CurrentCulture, errorLines,
                    string.Format(CultureInfo.CurrentCulture, "Dynamic script with name '{0}' is not found!", scriptName));

            if (minimize &&
                !scriptName.StartsWith("Bundle.", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    var result = cssMinifier.MinifyCss(code, new()
                    {
                        LineBreakThreshold = 1000
                    });

                    if (!result.HasErrors)
                        code = result.Code;
                }
                catch (Exception ex)
                {
                    logger?.LogError(ex, "Error while minifying {script}", scriptName);
                }
            }

            var sourceUrl = "~/DynJS.axd/" + scriptName;

            var pos = 0;
            var sb = new StringBuilder();
            if (processImports)
            {
                // e.g. the ones that a bundle in this one could not embed
                foreach (var statement in ReadImports(code, sourceUrl, out pos))
                    sb.Append(statement.Text ?? context.AddTopImport(
                        RewriteUrl(GetContentPath(sourceUrl), statement.Url, rootPrefix), statement.Condition));
            }

            return sb.Append(RewriteUrls(sourceUrl, code[pos..], rootPrefix)).ToString();
        }
        finally
        {
            recursionCheck.Remove(scriptName);
        }
    }

    /// <summary>
    /// Gets the folder of a file as an address that starts and ends with a slash.
    /// </summary>
    private static string GetContentPath(string sourceUrl)
    {
        var path = sourceUrl.StartsWith('~') ? sourceUrl[1..] : sourceUrl;
        path = path[..(path.LastIndexOf('/') + 1)];

        // a folder may have characters that can't be in an address, or in one without quotes
        return new PathString(path.StartsWith('/') ? path : "/" + path).ToUriComponent()
            .Replace("(", "%28", StringComparison.Ordinal)
            .Replace(")", "%29", StringComparison.Ordinal)
            .Replace("'", "%27", StringComparison.Ordinal);
    }

    /// <summary>
    /// Returns true for an address that is relative to the file, so not for one with
    /// a protocol, a data address, one from the root, or an element in the same document.
    /// </summary>
    private static bool IsRelativeUrl(string url)
    {
        return !string.IsNullOrWhiteSpace(url) &&
            url[0] != '/' &&
            url[0] != '#' &&
            !UrlSchemeRegex().IsMatch(url);
    }

    private static string RewriteUrl(string contentPath, string url, string rootPrefix)
    {
        var original = url;
        url = RemoveLineBreaks(url).Trim();
        if (!IsRelativeUrl(url))
            return original;

        // the part after the path is kept as it is
        var end = url.IndexOfAny(['?', '#']);
        var suffix = end >= 0 ? url[end..] : "";
        var path = end >= 0 ? url[..end] : url;
        var isFolder = path.Length == 0 || path.EndsWith('/');

        return rootPrefix + ResolveRelativePath(contentPath, path) + (isFolder ? "/" : "") + suffix;
    }

    /// <summary>
    /// Removes the escaped line breaks, which are not a part of the address, e.g.
    /// esbuild adds one before a data address when the line is too long.
    /// </summary>
    private static string RemoveLineBreaks(string url)
    {
        return url.Contains('\n') ? url.Replace("\\\r\n", "", StringComparison.Ordinal)
            .Replace("\\\n", "", StringComparison.Ordinal) : url;
    }

    private string RewriteUrls(string sourceUrl, string content, string rootPrefix)
    {
        if (string.IsNullOrEmpty(content) ||
            string.IsNullOrEmpty(sourceUrl))
            return content;

        var contentPath = GetContentPath(sourceUrl);

        try
        {
            return CssUrlRegex().Replace(content, match =>
            {
                var url = match.Groups["url"];
                var start = url.Index - match.Index;
                return string.Concat(match.ValueSpan[..start],
                    RewriteUrl(contentPath, url.Value, rootPrefix),
                    match.ValueSpan[(start + url.Length)..]);
            });
        }
        catch (RegexMatchTimeoutException ex)
        {
            // a bundle request must never hang on a file, so its urls are left as is
            logger?.LogWarning(ex, "Timed out while rewriting the urls in {sourceFile}, " +
                "its relative urls are not rewritten", sourceUrl);
            return content;
        }
    }

    /// <summary>
    /// Reads the <c>@import</c> statements in front of the rules, and the <c>@layer</c> statements before them.
    /// </summary>
    /// <param name="code">The code.</param>
    /// <param name="sourceUrl">The address of the file.</param>
    /// <param name="end">The position after the last import, zero if there are none.</param>
    private List<CssImportStatement> ReadImports(string code, string sourceUrl, out int end)
    {
        var statements = new List<CssImportStatement>();
        end = 0;
        try
        {
            var pos = 0;
            Match match;
            while ((match = ImportRegex().Match(code, pos)).Success)
            {
                pos = match.Index + match.Length;
                if (match.Groups["import"].Success)
                {
                    statements.Add(new(null, ExtractImportUrl(match.Groups["import"].Value),
                        match.Groups["condition"].Value.Trim()));
                    end = pos;
                }
                else if (end > 0)
                {
                    // an import after this one is not valid
                    break;
                }
                else if (match.Groups["layer"].Success)
                    statements.Add(new(match.Groups["layer"].Value, "", ""));
            }
        }
        catch (RegexMatchTimeoutException ex)
        {
            // a bundle request must never hang on a file, so the file
            // is included as is, with its @import statements untouched
            logger?.LogWarning(ex, "Timed out while looking for @import statements in {sourceFile}, " +
                "its imports are not processed", sourceUrl);
            end = 0;
        }

        if (end == 0)
            statements.Clear();

        return statements;
    }

    private string LoadCssFile(string sourcePath, string sourceUrl,
        bool minimize, bool useMinCSS, string rootPrefix, bool processImports,
        HashSet<string> noMinimize, CssBundleContext context, HashSet<string> stack)
    {
        var info = hostEnvironment.WebRootFileProvider.GetFileInfo(sourcePath);
        if (!info.Exists)
            return string.Format(CultureInfo.CurrentCulture, errorLines,
                string.Format(CultureInfo.CurrentCulture, "File {0} is not found!", sourcePath));

        var minifyThis = minimize &&
            !noMinimize.Contains(sourceUrl) &&
            !sourcePath.EndsWith(".min.css", StringComparison.OrdinalIgnoreCase);

        string code;
        var usedMin = false;

        if (minifyThis && useMinCSS)
        {
            var minPath = System.IO.Path.ChangeExtension(sourcePath, ".min.css");
            var minInfo = hostEnvironment.WebRootFileProvider.GetFileInfo(minPath);
            if (minInfo.Exists)
            {
                using var sr = new System.IO.StreamReader(minInfo.CreateReadStream());
                code = sr.ReadToEnd();
                usedMin = true;
            }
            else
            {
                using var sr = new System.IO.StreamReader(info.CreateReadStream());
                code = sr.ReadToEnd();
            }
        }
        else
        {
            using var sr = new System.IO.StreamReader(info.CreateReadStream());
            code = sr.ReadToEnd();
        }

        try
        {
            code = SourceMappingRegex().Replace(code, "");
        }
        catch (RegexMatchTimeoutException ex)
        {
            logger?.LogWarning(ex, "Timed out while removing the source mapping comments of {sourceFile}, " +
                "they are left as is", sourceUrl);
        }

        if (!processImports)
        {
            if (minifyThis && !usedMin)
                code = MinifyCss(code, sourceUrl, "");

            return RewriteUrls(sourceUrl, code, rootPrefix);
        }

        var imports = ReadImports(code, sourceUrl, out var pos);

        // only the file's own content (excluding the leading @import lines) is
        // minified here; imported files are minified independently on their own
        var rest = RewriteUrls(sourceUrl, code[pos..], rootPrefix);

        if (minifyThis && !usedMin)
            rest = MinifyCss(rest, sourceUrl, rootPrefix);

        if (imports.Count == 0)
            return rest;

        var sb = new StringBuilder();

        // one of another site, or with a condition that isn't known, can't be embedded
        string getImportPath(CssImportStatement import, CssImportCondition? condition) =>
            condition != null && IsRelativeUrl(import.Url) ? ResolveRelativePath(sourcePath, GetFilePath(import.Url)) : "";

        var lastTopImport = imports.FindLastIndex(x => x.Text == null &&
            getImportPath(x, CssImportCondition.TryParse(x.Condition)).Length == 0);

        for (var i = 0; i < imports.Count; i++)
        {
            var import = imports[i];
            if (import.Text != null)
            {
                sb.Append(import.Text).Append('\n');
                continue;
            }

            var condition = CssImportCondition.TryParse(import.Condition);
            var importPath = getImportPath(import, condition);

            // the ones that aren't embedded are moved to the top, so one with a condition that comes before them is not
            // embedded either, as its rules would come after theirs. This isn't possible after other content
            if (importPath.Length == 0 || (i < lastTopImport && !condition!.IsEmpty && !context.HasContent))
            {
                addTopImport(import);
                continue;
            }

            var importUrl = "~/" + importPath;
            if (!context.ShouldEmbed(importUrl, condition!.IsEmpty ? "" : import.Condition) ||
                !stack.Add(importUrl))
                continue;

            try
            {
                var importContext = condition.IsEmpty ? context : context.CreateForBlock();
                var imported = LoadCssFile(importPath, importUrl, minimize, useMinCSS,
                    rootPrefix, true, noMinimize, importContext, stack);

                if (condition.IsEmpty)
                {
                    sb.Append(imported);
                    context.HasContent = true;
                }
                else if (!importContext.HasTopImports && new CssScanner(imported).CanBeWrapped)
                {
                    sb.Append(condition.Wrap(imported));
                    context.HasContent = true;
                }
                else
                    addTopImport(import);
            }
            finally
            {
                stack.Remove(importUrl);
            }

            sb.Append('\n');
        }

        void addTopImport(CssImportStatement import)
        {
            sb.Append(context.AddTopImport(RewriteUrl(GetContentPath(sourceUrl), import.Url, rootPrefix), import.Condition));
        }

        sb.Append(rest);
        return sb.ToString();
    }

    private string MinifyCss(string code, string sourceUrl, string rootPrefix)
    {
        try
        {
            // the addresses in the code are already rewritten for the root of the bundle
            return minifiedCode.GetOrMinify(rootPrefix + "|" + sourceUrl, code, source =>
            {
                var result = cssMinifier.MinifyCss(source, new()
                {
                    LineBreakThreshold = 1000
                });

                return result.HasErrors ? null : result.Code;
            });
        }
        catch (Exception ex)
        {
            logger?.LogError(ex, "Error minifying CSS: {sourceFile}", sourceUrl);
        }

        return code;
    }

    private static string ExtractImportUrl(string statement)
    {
        statement = statement.Trim();
        if (statement.StartsWith("url(", StringComparison.OrdinalIgnoreCase))
            statement = statement[4..^1].Trim();

        if (statement.Length >= 2 &&
            ((statement[0] == '"' && statement[^1] == '"') ||
             (statement[0] == '\'' && statement[^1] == '\'')))
            statement = statement[1..^1];

        return RemoveLineBreaks(statement).Trim();
    }

    private static string GetFilePath(string url)
    {
        var end = url.IndexOfAny(['?', '#']);
        return Uri.UnescapeDataString(end >= 0 ? url[..end] : url).Replace('\\', '/');
    }

    private static string ResolveRelativePath(string sourcePath, string relativePath)
    {
        var slash = sourcePath.LastIndexOf('/');
        var baseDir = slash >= 0 ? sourcePath[..slash] : "";
        var combined = (baseDir.Length > 0 ? baseDir + "/" : "") + relativePath;

        var segments = new List<string>();
        foreach (var part in combined.Split('/'))
        {
            if (part.Length == 0 || part == ".")
                continue;

            if (part == "..")
            {
                if (segments.Count > 0)
                    segments.RemoveAt(segments.Count - 1);
                continue;
            }

            segments.Add(part);
        }

        return string.Join("/", segments);
    }

    [GeneratedRegex(@"^\s*\/\*\s*[#@]\s?(source(?:Mapping)?URL)=\s*(\S+)\s*\*\/\s*$", RegexOptions.Multiline, matchTimeoutMilliseconds: 5000)]
    private static partial Regex SourceMappingRegex();
    // the comment atom only has a single way to match, so the leading
    // comment/whitespace run can't cause catastrophic backtracking; a plain
    // "(?:/\*.*?\*/|\s)*" with Singleline can end a comment at any of the
    // following "*/" positions, and go on from there whenever that one is
    // directly followed by another comment, so the time it takes doubled with
    // every comment in the file that directly follows another one (a CSS file
    // with ~30 such comment pairs never finished matching). The timeout is
    // only a safety net, the pattern is linear. The other two patterns are
    // linear for a stylesheet that anyone would write, and quadratic for e.g.
    // thousands of blank lines in a row, or of "url(" with no ")" after them,
    // so they have the same timeout, as a bundle request must never hang.
    [GeneratedRegex(@"\G(?:/\*(?:[^*]|\*(?!/))*\*/|\s)*(?:" +
        @"@charset\s+""[^""]*""\s*;|" +
        @"(?<layer>@layer\s[^;{}@]+;)|" +
        @"@import(?=[\s""'/])(?:/\*(?:[^*]|\*(?!/))*\*/|\s)*" +
        @"(?<import>url\((?:\s*""[^""]*""\s*|\s*'[^']*'\s*|[^)]*)\)|""[^""]*""|'[^']*')" +
        @"(?<condition>(?:/\*(?:[^*]|\*(?!/))*\*/|[^;{}/]|/(?!\*))*);)",
        RegexOptions.Singleline | RegexOptions.IgnoreCase, matchTimeoutMilliseconds: 5000)]
    private static partial Regex ImportRegex();
    // an address in quotes is matched as a whole, as e.g. an image inside a data address may have a url() itself
    [GeneratedRegex(@"url\(\s*(?:""(?<url>(?:[^""\\\n]|\\(?:\r\n|[\s\S]))*)""\s*|'(?<url>(?:[^'\\\n]|\\(?:\r\n|[\s\S]))*)'\s*|" +
        @"(?<url>(?:[^\\)""'\s]|\\[\s\S])(?:[^\\)]|\\[\s\S])*))\)", RegexOptions.IgnoreCase, matchTimeoutMilliseconds: 5000)]
    private static partial Regex CssUrlRegex();
    [GeneratedRegex(@"^[a-z][a-z0-9+.\-]*:", RegexOptions.IgnoreCase, matchTimeoutMilliseconds: 5000)]
    private static partial Regex UrlSchemeRegex();
}
