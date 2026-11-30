using System.Text.RegularExpressions;

namespace Serenity;

/// <summary>
/// A name pattern with wildcards, e.g. "aud_*" or "Northwind.*", which is compiled once and matched many times: * matches
/// any text, and ? one character unless it is turned off. A pattern without wildcards is compared as a string, and "*"
/// matches any name, without a regular expression. The case is ignored by default.
/// </summary>
public sealed class WildcardPattern
{
    private readonly Regex? regex;
    private readonly StringComparison comparison;

    /// <summary>
    /// Creates a pattern.
    /// </summary>
    /// <param name="pattern">The pattern, e.g. "aud_*".</param>
    /// <param name="ignoreCase">Whether the case is ignored, true by default.</param>
    /// <param name="questionMark">Whether ? matches one character, true by default; else it is a character of its own.</param>
    public WildcardPattern(string pattern, bool ignoreCase = true, bool questionMark = true)
    {
        Pattern = pattern ?? throw new ArgumentNullException(nameof(pattern));
        comparison = ignoreCase ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
        MatchesAll = pattern.Length > 0 && pattern.All(x => x == '*');
        HasWildcards = pattern.Contains('*', StringComparison.Ordinal) || (questionMark && pattern.Contains('?', StringComparison.Ordinal));

        if (HasWildcards && !MatchesAll)
        {
            var escaped = Regex.Escape(pattern).Replace(@"\*", ".*", StringComparison.Ordinal);
            if (questionMark)
                escaped = escaped.Replace(@"\?", ".", StringComparison.Ordinal);

            // only literals, ".*" and "." are in it, so matching a name doesn't backtrack much
            regex = new Regex("^" + escaped + "$", RegexOptions.CultureInvariant | RegexOptions.Singleline |
                (ignoreCase ? RegexOptions.IgnoreCase : RegexOptions.None));
        }
    }

    /// <summary>
    /// Gets the pattern as it was written.
    /// </summary>
    public string Pattern { get; }

    /// <summary>
    /// Gets whether the pattern has wildcards.
    /// </summary>
    public bool HasWildcards { get; }

    /// <summary>
    /// Gets whether the pattern matches any name, e.g. "*".
    /// </summary>
    public bool MatchesAll { get; }

    /// <summary>
    /// Gets whether a name matches the pattern.
    /// </summary>
    /// <param name="name">The name, which never matches when it is null.</param>
    public bool IsMatch(string? name)
    {
        if (name is null)
            return false;

        if (MatchesAll)
            return true;

        return regex?.IsMatch(name) ?? string.Equals(name, Pattern, comparison);
    }

    /// <summary>
    /// Creates the patterns of some texts, leaving out the empty ones.
    /// </summary>
    /// <param name="patterns">The texts of the patterns.</param>
    /// <param name="ignoreCase">Whether the case is ignored, true by default.</param>
    /// <param name="questionMark">Whether ? matches one character, true by default.</param>
    public static WildcardPattern[] Create(IEnumerable<string?>? patterns, bool ignoreCase = true, bool questionMark = true)
    {
        return [.. (patterns ?? []).Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => new WildcardPattern(x!.Trim(), ignoreCase, questionMark))];
    }

    /// <summary>
    /// Gets whether any of the patterns matches any of the names.
    /// </summary>
    /// <param name="patterns">The patterns.</param>
    /// <param name="names">The names.</param>
    public static bool IsMatchAny(IEnumerable<WildcardPattern>? patterns, params IEnumerable<string?> names)
    {
        if (names is null)
            throw new ArgumentNullException(nameof(names));
        return patterns != null && patterns.Any(pattern => names.Any(pattern.IsMatch));
    }

    /// <inheritdoc/>
    public override string ToString() => Pattern;
}
