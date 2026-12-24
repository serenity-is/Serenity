#nullable enable
namespace Serenity.IO;

/// <summary>
/// A fast glob implementation, compatible with the .gitignore patterns of GIT.
/// </summary>
public class GlobFilter
{
    private readonly GlobFilter? excludeFilter;
    private readonly HashSet<string>? extensions;
    private readonly List<string>? startsWith;
    private readonly List<string>? endsWith;
    private readonly List<string>? contains;
    private readonly HashSet<string>? exactMatch;
    private readonly List<Tuple<string?, bool, string>>? startsWithAndEndsWith;
    private readonly List<Tuple<string, bool, string>>? containsAndEndsWith;

    private readonly bool isActive;
    private readonly List<Func<string, bool>> matchers;

    private readonly char[] DotAsteriskSlashBackQue = ['.', '*', '/', '\\', '?'];
    private readonly char[] AsteriskSlashBackQue = ['*', '/', '\\', '?'];
    private readonly char[] AsteriskQue = ['*', '?'];
    private readonly char[] FolderSeps = ['\\', '/'];

    /// <summary>
    /// Creates a new <see cref="GlobFilter"/> containing both include and exclude patterns.
    /// When <paramref name="include"/> is <c>null</c> or empty, all files are included by default,
    /// unless they match a pattern in the <paramref name="exclude"/> list.
    /// When <paramref name="exclude"/> is <c>null</c>, it is ignored.
    /// </summary>
    /// <param name="include">The list of include patterns.</param>
    /// <param name="exclude">The list of exclude patterns.</param>
    public GlobFilter(IEnumerable<string> include, IEnumerable<string> exclude)
        : this(include)
    {
        if (exclude != null)
        {
            var excludes = exclude.Where(x => !string.IsNullOrEmpty(x));
            if (excludes.Any())
                excludeFilter = new GlobFilter(excludes);
        }
    }

    /// <summary>
    /// Creates a new <see cref="GlobFilter"/> with just the include globs.
    /// </summary>
    /// <param name="globs">The list of patterns.</param>
    public GlobFilter(IEnumerable<string> globs)
    {
        matchers = [];

        if (globs == null)
            return;

        foreach (var glob in globs)
        {
            if (string.IsNullOrEmpty(glob))
                continue;

            isActive = true;

            var s = glob.Replace('\\', '/');

            var starDotIndex = s.IndexOf("*.", StringComparison.Ordinal);

            // exact match
            if (s[0] == '/' &&
                s[^1] != '/' &&
                s.IndexOfAny(AsteriskQue, 1) < 0)
            {
                exactMatch ??= new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                exactMatch.Add(s[1..]);
                continue;
            }

            // simple extension filter (*.txt)
            if (starDotIndex == 0 &&
                s.IndexOfAny(DotAsteriskSlashBackQue, 2) < 0)
            {
                extensions ??= new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                extensions.Add(s[1..]);
                continue;
            }

            // simple extension filter with extra dot (*.csproj.user)
            if (starDotIndex == 0 &&
                s.IndexOfAny(AsteriskSlashBackQue, 2) < 0)
            {
                endsWith ??= [];

                endsWith.Add(s[1..]);
                continue;
            }

            // subdirectory under root and extension (/bin/some/*.txt)
            if (starDotIndex > 1 &&
                s[starDotIndex - 1] == '/' &&
                s[0] == '/' &&
                s.IndexOfAny(AsteriskSlashBackQue, starDotIndex + 2) < 0 &&
                s.LastIndexOfAny(AsteriskQue, starDotIndex - 1) < 0)
            {
                startsWithAndEndsWith ??= [];
                startsWithAndEndsWith.Add(new(s[1..starDotIndex], false, s[(starDotIndex + 1)..]));
                continue;
            }

            // extension under root (/*.txt)
            if (starDotIndex == 1 &&
                s[0] == '/' &&
                s.IndexOfAny(AsteriskSlashBackQue, starDotIndex + 2) < 0)
            {
                startsWithAndEndsWith ??= [];
                startsWithAndEndsWith.Add(new(null, false, s[(starDotIndex + 1)..]));
                continue;
            }

            // directory filter at any depth (.git/)
            if (s[^1] == '/' &&
                s[0] != '/' &&
                s.IndexOfAny(AsteriskQue, 1) < 0)
            {
                contains ??= [];

                startsWith ??= [];

                contains.Add('/'.ToString() + s);
                startsWith.Add(s);

                continue;
            }

            // directory filter at root (/Imports/)
            if (s[^1] == '/' &&
                s[0] == '/' &&
                s.IndexOfAny(AsteriskQue) < 0)
            {
                startsWith ??= [];

                startsWith.Add(s[1..]);
                continue;
            }

            // folder than any then extension (App_Data/**/*.log) or (/App_Code/**/*.xyz)
            if (starDotIndex > 4 &&
                s[starDotIndex - 1] == '/' &&
                s[starDotIndex - 2] == '*' &&
                s[starDotIndex - 3] == '*' &&
                s[starDotIndex - 4] == '/' &&
                s.LastIndexOfAny(AsteriskQue, starDotIndex - 5) < 0 &&
                s.IndexOfAny(AsteriskSlashBackQue, starDotIndex + 2) < 0)
            {
                startsWithAndEndsWith ??= [];

                if (s[0] == '/')
                {
                    startsWithAndEndsWith.Add(new(s.Substring(1, starDotIndex - 4), true, s[(starDotIndex + 1)..]));
                }
                else
                {
                    containsAndEndsWith ??= [];
                    startsWithAndEndsWith.Add(new(s[..(starDotIndex - 3)], true, s[(starDotIndex + 1)..]));
                    containsAndEndsWith.Add(new('/'.ToString() + s[..(starDotIndex - 3)], true, s[(starDotIndex + 1)..]));
                }

                continue;
            }

            if (s.IndexOfAny(AsteriskQue) < 0)
            {
                exactMatch ??= new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                if (s[0] == '/')
                {
                    exactMatch.Add(s[..]);
                }
                else
                {
                    exactMatch.Add(s[..]);

                    endsWith ??= [];

                    endsWith.Add('/' + s[..]);
                }

                continue;
            }

            if (s[0] == '*' && s.IndexOfAny(AsteriskSlashBackQue, 1) < 0)
            {
                endsWith ??= [];

                endsWith.Add(s[1..]);
                continue;
            }

            if (s[0] == '/' &&
                s.Length > 2 &&
                s[1] == '*' &&
                s.IndexOfAny(AsteriskSlashBackQue, 2) < 0)
            {
                startsWithAndEndsWith ??= [];
                startsWithAndEndsWith.Add(new(null, false, s[2..]));
                continue;
            }

            matchers.Add(ToMatcher(s));
        }
    }

    private static Func<string, bool> ToMatcher(string glob)
    {
        return ToMatcherRegex(glob);
    }

    private static Func<string, bool> ToMatcherRegex(string glob)
    {
        var regex = WildcardToRegex(NormalizeGlob(glob)!);
        return regex.IsMatch;
    }

    /// <summary>
    /// Determines whether the specified path is matching this filter.
    /// </summary>
    /// <param name="path">The path.</param>
    /// <returns>
    ///   <c>true</c> if the specified path is match; otherwise, <c>false</c>.
    /// </returns>
    public bool IsMatch(string? path)
    {
        if (string.IsNullOrEmpty(path))
            return false;

        path = path?.Replace('\\', '/');

        if (excludeFilter != null &&
            excludeFilter.IsMatch(path))
            return false;

        if (!isActive)
            return true;

        if (extensions != null)
        {
            var extension = System.IO.Path.GetExtension(path);
            if (extension != null &&
                extensions.Contains(extension))
                return true;
        }

        if (contains != null &&
            contains.Any(x => path!.IndexOf(x, StringComparison.OrdinalIgnoreCase) >= 0))
            return true;

        if (exactMatch != null &&
            exactMatch.Contains(path!))
            return true;

        if (startsWith != null &&
            startsWith.Any(x => path!.StartsWith(x, StringComparison.OrdinalIgnoreCase)))
            return true;

        if (endsWith != null &&
            endsWith.Any(x => path!.EndsWith(x, StringComparison.OrdinalIgnoreCase)))
            return true;

        if (startsWithAndEndsWith != null &&
            startsWithAndEndsWith.Any(x =>
            {
                if (!path!.EndsWith(x.Item3, StringComparison.OrdinalIgnoreCase))
                    return false;

                if (x.Item1 == null)
                {
                    if (path.Length > x.Item3.Length &&
                        path.LastIndexOfAny(FolderSeps, path.Length - x.Item3.Length - 1) >= 0)
                        return false;
                }
                else
                {
                    if (!path.StartsWith(x.Item1, StringComparison.OrdinalIgnoreCase))
                        return false;

                    if (!x.Item2 &&
                        path.IndexOfAny(FolderSeps, x.Item1.Length) >= 0)
                    {
                        return false;
                    }
                }

                return true;
            }))
        {
            return true;
        }

        if (containsAndEndsWith != null &&
            containsAndEndsWith.Any(x =>
            {
                if (!path!.EndsWith(x.Item3, StringComparison.OrdinalIgnoreCase))
                    return false;

                if (x.Item1 == null)
                {
                    if (path.Length > x.Item3.Length &&
                        path.LastIndexOfAny(FolderSeps, path.Length - x.Item3.Length - 1) >= 0)
                        return false;
                }
                else
                {
                    var idx = path.IndexOf(x.Item1, StringComparison.OrdinalIgnoreCase);
                    if (idx < 0)
                        return false;

                    if (!x.Item2 &&
                        path.IndexOfAny(FolderSeps, idx + x.Item1.Length) >= 0)
                    {
                        return false;
                    }
                }

                return true;
            }))
        {
            return true;
        }

        if (matchers != null && matchers.Any(x => x(path!)))
            return true;

        return false;
    }

    /// <summary>
    /// Converts a wildcard pattern to a compiled regular expression. Inspired by the NuGet source code.
    /// </summary>
    /// <param name="wildcard">The wildcard pattern.</param>
    /// <returns>A compiled regular expression that matches the given wildcard pattern.</returns>
    private static Regex WildcardToRegex(string wildcard)
    {
        var pattern = Regex.Escape(wildcard);
        pattern = pattern
            .Replace(@"\.\*\*", @"\.[^/.]*") // .** should not match on ../file or ./file but will match .file
            // For recursive wildcards /**/, include the current directory. This matches the same paths as "(.+/)*",
            // which has exponentially many ways to split the folders of a path, e.g. took seconds for 25+ levels
            .Replace(@"\*\*/", "(.+/)?")
            .Replace(@"\*\*", ".*") // For recursive wildcards that don't end in a slash e.g. **.txt would be treated as a .txt file at any depth
            .Replace(@"\*", "[^/]*") // For non recursive searches, limit it any character that is not a directory separator
            .Replace(@"\?", "[^/]"); // ? translates to a single character that is not a directory separator

        // a folder can be given with a separator at its end
        if (wildcard.EndsWith('*'))
            pattern += "/?";

        return new Regex('^' + pattern + '$', RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.ExplicitCapture | RegexOptions.CultureInvariant);
    }

    /// <summary>
    /// Normalizes the glob by replacing back slashes and adding the appropriate recursive prefixes and suffixes.
    /// </summary>
    /// <param name="glob">The glob pattern.</param>
    /// <returns>The normalized glob pattern, or <c>null</c> if the input is null or empty.</returns>
    private static string? NormalizeGlob(string? glob)
    {
        if (string.IsNullOrEmpty(glob))
            return glob;

        if (glob![0] == '/' ||
            glob[0] == '\\')
            glob = glob[1..];
        else if (!glob.StartsWith("**", StringComparison.Ordinal))
            glob = "**/" + glob;

        if (glob[^1] == '/' ||
            glob[^1] == '\\')
            glob += "**/*";

        return glob;
    }
}
