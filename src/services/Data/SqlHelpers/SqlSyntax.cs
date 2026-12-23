namespace Serenity.Data;

/// <summary>
/// Contains SQL syntax helpers.
/// </summary>
public static class SqlSyntax
{
    // One nested class per array: using one cache doesn't initialize the others,
    // and other SqlSyntax members initialize none. The CLR still guarantees
    // exactly-once initialization for each.
    private static class IndexParamCache
    {
        internal static readonly string[] Values;

        static IndexParamCache()
        {
            Values = new string[1000];
            for (int index = 0; index < Values.Length; index++)
                Values[index] = "@p" + index;
        }
    }

    private static class TableAliasCache
    {
        internal static readonly string[] Values;

        static TableAliasCache()
        {
            Values = new string[100];
            for (int i = 0; i < Values.Length; i++)
                Values[i] = "T" + i.ToString(CultureInfo.InvariantCulture);
        }
    }

    private static class TableAliasDotCache
    {
        internal static readonly string[] Values;

        static TableAliasDotCache()
        {
            Values = new string[100];
            for (int i = 0; i < Values.Length; i++)
                Values[i] = "T" + i.ToString(CultureInfo.InvariantCulture) + ".";
        }
    }

    private static readonly CultureInfo _invariant = CultureInfo.InvariantCulture;

    /// <summary>
    ///   Returns an indexed parameter name like @p123.
    /// </summary>
    /// <param name="param">
    ///   The parameter index.
    /// </param>
    /// <returns>
    ///   The parameter name.
    /// </returns>
    public static string IndexParam(this int param)
    {
        if (param >= 0 && param < IndexParamCache.Values.Length)
            return IndexParamCache.Values[param];
        else
            return "@p" + param;
    }

    /// <summary>
    /// Creates a table alias like T0.
    /// </summary>
    /// <param name="joinIndex">Index of the join.</param>
    /// <returns>The table alias.</returns>
    public static string TableAlias(this int joinIndex)
    {
        if (joinIndex >= 0 && joinIndex < TableAliasCache.Values.Length)
            return TableAliasCache.Values[joinIndex];
        else
            return "T" + joinIndex.ToString(_invariant);
    }

    /// <summary>
    /// Creates a table alias dot like "T0.".
    /// </summary>
    /// <param name="joinIndex">Index of the join.</param>
    /// <returns>The table alias dot.</returns>
    public static string TableAliasDot(this int joinIndex)
    {
        if (joinIndex >= 0 && joinIndex < TableAliasDotCache.Values.Length)
            return TableAliasDotCache.Values[joinIndex];
        else
            return "T" + joinIndex.ToString(_invariant) + ".";
    }

    private static readonly HashSet<string> ReservedKeywordForAny =
        new([
            ..FirebirdDialect.ReservedKeywords,
            ..MySqlDialect.ReservedKeywords,
            ..OracleDialect.ReservedKeywords,
            ..PostgresDialect.ReservedKeywords,
            ..SqliteDialect.ReservedKeywords,
            ..SqlServer2000Dialect.ReservedKeywords
        ], StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Returns true if the specified identifier is a SQL keyword in any of the
    /// known dialects.
    /// </summary>
    /// <param name="identifier">The identifier.</param>
    /// <returns>True if the identifier is a reserved keyword in any dialect; otherwise, false.</returns>
    public static bool IsReservedKeywordForAny(string identifier)
    {
        if (string.IsNullOrEmpty(identifier))
            return false;

        return ReservedKeywordForAny.Contains(identifier);
    }

    /// <summary>
    /// Determines whether the specified string is a valid SQL identifier.
    /// </summary>
    /// <param name="s">The string.</param>
    /// <returns>
    ///   <c>true</c> if is valid identifier; otherwise, <c>false</c>.
    /// </returns>
    public static bool IsValidIdentifier(string? s)
    {
        if (string.IsNullOrEmpty(s))
            return false;

        var c = s[0];
        if (c != '_' && !char.IsLetter(c))
            return false;

        for (var i = 1; i < s.Length; i++)
        {
            c = s[i];
            if (c != '_' && !char.IsLetterOrDigit(c))
                return false;
        }

        return true;
    }

    /// <summary>
    /// Determines whether the specified string is a valid quoted SQL identifier.
    /// </summary>
    /// <param name="s">The string.</param>
    /// <returns>
    ///   <c>true</c> if valid quoted identifier; otherwise, <c>false</c>.
    /// </returns>
    public static bool IsValidQuotedIdentifier(string s)
    {
        if (!IsQuoted(s))
            return IsValidIdentifier(s);

        if (s[1] == ' ' || s[^2] == ' ')
            return false;

        char c;
        for (var i = 2; i <= s.Length - 2; i++)
        {
            c = s[i];
            if (c != ' ' &&
                c != '_' &&
                !char.IsLetterOrDigit(c))
                return false;
        }

        return true;
    }

    /// <summary>
    /// Determines whether the specified string is quoted.
    /// </summary>
    /// <param name="s">The s.</param>
    /// <returns>
    ///   <c>true</c> if the specified string is quoted; otherwise, <c>false</c>.
    /// </returns>
    public static bool IsQuoted(string s)
    {
        if (string.IsNullOrEmpty(s) || s.Length < 3)
            return false;

        return s[0] switch
        {
            '[' => IsQuotedWith(s, '[', ']'),
            '"' => IsQuotedWith(s, '"', '"'),
            '`' => IsQuotedWith(s, '`', '`'),
            _ => false
        };
    }

    /// <summary>
    /// Determines whether the string is a name in the specified quotes, or several of them with
    /// dots between, e.g. <c>[dbo].[Orders]</c>. A closing quote inside a name must be doubled.
    /// </summary>
    /// <param name="s">The string.</param>
    /// <param name="open">The opening quote.</param>
    /// <param name="close">The closing quote.</param>
    /// <param name="canEscape">False when there is no way to write a closing quote in a name.</param>
    internal static bool IsQuotedWith(string s, char open, char close, bool canEscape = true)
    {
        if (s.Length < 2 || s[0] != open || s[^1] != close)
            return false;

        var i = 1;
        while (i < s.Length)
        {
            if (s[i] != close)
            {
                i++;
                continue;
            }

            if (i == s.Length - 1)
                return true;

            if (canEscape && s[i + 1] == close)
                i += 2;
            else if (i + 2 < s.Length && s[i + 1] == '.' && s[i + 2] == open)
                i += 3;
            else
                return false;
        }

        return false;
    }

    /// <summary>
    /// Determines whether the string only has characters that stay as they are, or become a question mark or
    /// a similar letter, in a connection whose character set doesn't have them. The others, e.g. typographic
    /// quotes, should be sent as a parameter, not as a part of the SQL text.
    /// </summary>
    /// <param name="s">The string.</param>
    /// <returns>True if the text only has such characters.</returns>
    public static bool IsPlainText(string? s)
    {
        if (string.IsNullOrEmpty(s) || System.Text.Ascii.IsValid(s))
            return true;

        for (var i = 0; i < s.Length; i++)
        {
            var c = s[i];
            if (char.IsAscii(c))
                continue;

            if (char.IsHighSurrogate(c) && i + 1 < s.Length && char.IsLowSurrogate(s[i + 1]))
            {
                i++;
                continue;
            }

            var isPlain = char.GetUnicodeCategory(c) switch
            {
                UnicodeCategory.UppercaseLetter or UnicodeCategory.LowercaseLetter or UnicodeCategory.TitlecaseLetter or
                    UnicodeCategory.OtherLetter or UnicodeCategory.DecimalDigitNumber or UnicodeCategory.LetterNumber or
                    UnicodeCategory.OtherNumber or UnicodeCategory.SpaceSeparator or UnicodeCategory.DashPunctuation or
                    UnicodeCategory.ConnectorPunctuation => c is not ('\u0149' or '\uA78B' or '\uA78C'),
                UnicodeCategory.MathSymbol => c != '\u2216',
                UnicodeCategory.CurrencySymbol => c is not ('\u00A5' or '\u20A9' or '\uFFE5' or '\uFFE6'),
                UnicodeCategory.OtherSymbol => c is < '\u275B' or > '\u2760',
                _ => c is '\u2026' or '\u2022' or '\u00B7' or '\u00A7' or '\u00B6' or '\u00BF' or '\u00A1'
            };

            if (!isPlain)
                return false;
        }

        return true;
    }

    /// <summary>
    /// Automatically brackets the string based on the <see cref="SqlSettings.AutoQuotedIdentifiers"/> setting
    /// and keywords for the passed dialect.
    /// </summary>
    /// <param name="s">The string.</param>
    /// <param name="dialect">The dialect.</param>
    /// <returns>The bracketed string.</returns>
    /// <remarks>
    /// Brackets are always square here by design: they are the canonical
    /// pre-translation form, replaced with dialect quotes at execution time
    /// (see BracketLocator). Do not use dialect.QuoteIdentifier instead, as it
    /// is conditional on some dialects (e.g. Oracle, Firebird) and would silently
    /// drop the quoting intent for plain identifiers.
    /// </remarks>
    public static string AutoBracket(string s, ISqlDialect? dialect = null)
    {
        if (string.IsNullOrEmpty(s))
            return s;

        if (IsQuoted(s))
            return s;

        if (!ShouldAutoQuote(dialect) &&
            !IsKeywordFor(s, dialect) &&
            !s.Contains(' '))
            return s;

        return '[' + s.Replace("]", "]]", StringComparison.Ordinal) + ']';
    }

    private static bool ShouldAutoQuote(ISqlDialect? dialect)
    {
        return dialect?.AutoQuotedIdentifiers ?? SqlSettings.DefaultDialect?.AutoQuotedIdentifiers ?? SqlSettings.AutoQuotedIdentifiers;
    }

    private static bool IsKeywordFor(string? s, ISqlDialect? dialect)
    { 
        return s != null && (dialect?.IsReservedKeyword(s) ?? IsReservedKeywordForAny(s));
    }

    /// <summary>
    /// Automatically brackets the string based on the dialect's <c>AutoQuotedIdentifier</c> setting,
    /// only if the identifier is valid.
    /// </summary>
    /// <param name="s">The string.</param>
    /// <param name="dialect">Target dialect; <see cref="SqlSettings.DefaultDialect"/> is used if null.</param>
    /// <returns>The bracketed string.</returns>
    /// <remarks>
    /// This method only brackets unquoted, simple identifiers. It deliberately does not try to
    /// recognize names containing spaces (or other characters that make them invalid simple
    /// identifiers), because its input may instead be a subquery, function call, or other SQL
    /// expression. Such table or column names must be bracketed by the caller, for example
    /// <c>[Some Table]</c> in a <c>TableName</c> definition or <c>.Select("[Some Column]")</c>.
    /// Handling those ambiguous names is not this method's responsibility.
    /// </remarks>
    public static string? AutoBracketValid(string? s, ISqlDialect? dialect = null)
    {
        if (!ShouldAutoQuote(dialect) &&
            !IsKeywordFor(s, dialect))
            return s;

        if (!IsValidIdentifier(s))
            return s;

        return '[' + s + ']';
    }

    /// <summary>
    /// Unquotes the specified string.
    /// </summary>
    /// <param name="s">The string.</param>
    /// <returns>The unquoted string.</returns>
    public static string Unquote(string s)
    {
        if (!IsQuoted(s))
            return s;

        return s[1..^1];
    }

    internal static bool AreSameIdentifier(string left, string right)
    {
        return string.Equals(Unquote(left), Unquote(right), StringComparison.OrdinalIgnoreCase);
    }

    internal static void EnsureUniqueIdentifiers(IEnumerable<string> identifiers, string paramName)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var identifier in identifiers)
        {
            if (!seen.Add(Unquote(identifier)))
                throw new ArgumentException($"Field '{identifier}' has already been set.", paramName);
        }
    }
}
