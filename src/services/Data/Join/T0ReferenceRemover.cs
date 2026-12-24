using System.Text.RegularExpressions;

namespace Serenity.Data;

/// <summary>
/// Removes T0. references in SQL expression.
/// </summary>
public static class T0ReferenceRemover
{
    /// <summary>
    /// Removes the "t0." aliases in SQL expression.
    /// </summary>
    /// <param name="expression">The expression.</param>
    /// <returns>The expression with T0 references removed.</returns>
    /// <exception cref="ArgumentNullException">expression is null.</exception>
    public static string RemoveT0Aliases(string expression)
    {
        return RemoveT0Aliases(expression, null);
    }

    /// <summary>
    /// Removes the "t0." aliases in SQL expression. A subquery refers to the outer table by its name instead,
    /// as a column without a table would be searched in the tables of the subquery first.
    /// </summary>
    /// <param name="expression">The expression.</param>
    /// <param name="tableReference">The name to use for the outer table in subqueries. If null the
    /// alias is also removed there.</param>
    /// <returns>The expression with T0 references removed.</returns>
    internal static string RemoveT0Aliases(string expression, string? tableReference)
    {
        ArgumentNullException.ThrowIfNull(expression);

        var sb = new StringBuilder();
        var scope = Scope.Outer;
        Stack<Scope>? scopes = tableReference is null ? null : new();

        int startIdent = -1;
        int indexers = 0;
        for (var index = 0; index < expression.Length; index++)
        {
            var start = index;
            if (expression[index] == '[' && !SqlRegionScanner.IsIndexer(expression, index))
            {
                var end = index;
                if (SqlRegionScanner.TryReadBracketedIdentifier(expression, ref end, out var bracketed, indexers > 0))
                {
                    if (bracketed != null && end + 1 < expression.Length && expression[end + 1] == '.' &&
                        string.Equals(bracketed, "T0", StringComparison.OrdinalIgnoreCase))
                    {
                        if (scope == Scope.OwnAlias)
                            sb.Append(expression, start, end + 2 - start);
                        else if (scope == Scope.Subquery)
                            sb.Append(tableReference).Append('.');
                        index = end + 1;
                        startIdent = -1;
                        continue;
                    }

                    sb.Append(expression, start, end - start + 1);
                    index = end;
                    startIdent = -1;
                    continue;
                }
            }

            if (SqlRegionScanner.TrySkipQuotesAndComments(expression, ref index, skipBracketIdentifiers: false))
            {
                sb.Append(expression, start, index - start + 1);
                startIdent = -1;
                continue;
            }

            var c = expression[index];

            // the contents of an array are a part of the expression
            if (c == '[')
                indexers++;
            else if (c == ']' && indexers > 0)
                indexers--;
            else if (scopes is not null && c == '(')
            {
                scopes.Push(scope);
                if (scope != Scope.OwnAlias && IsSubquery(expression, index))
                    scope = DeclaresT0(expression, index) ? Scope.OwnAlias : Scope.Subquery;
            }
            else if (scopes is not null && c == ')' && scopes.Count > 0)
                scope = scopes.Pop();

            sb.Append(c);

            if (c == '_' || char.IsLetter(c))
            {
                if (startIdent < 0)
                    startIdent = index;
            }
            else if (char.IsDigit(c))
            {
            }
            else if (c == '.')
            {
                if (startIdent >= 0 &&
                    startIdent < index &&
                    index - startIdent == 2 &&
                    expression[startIdent + 1] == '0' &&
                    char.ToLowerInvariant(expression[startIdent]) == 't' &&
                    scope != Scope.OwnAlias)
                {
                    sb.Length -= 3;
                    if (scope == Scope.Subquery)
                        sb.Append(tableReference).Append('.');
                }

                startIdent = -1;
            }
            else
                startIdent = -1;
        }

        return sb.ToString();
    }

    private enum Scope
    {
        /// <summary>The columns of the outer table can be used without its name</summary>
        Outer,
        /// <summary>T0 is the outer table</summary>
        Subquery,
        /// <summary>T0 is a table of the subquery</summary>
        OwnAlias
    }

    // a name with one or more parts, which may be quoted
    private static readonly Regex TableNameRegex = new(
        @"^(?:[\w$#@]+|\[[^\]]+\]|""[^""]+""|`[^`]+`)(?:\.{1,2}(?:[\w$#@]+|\[[^\]]+\]|""[^""]+""|`[^`]+`))*$",
        RegexOptions.CultureInvariant);

    /// <summary>
    /// Gets the text that a subquery can use for a table of the outer statement.
    /// </summary>
    /// <param name="tableName">The table name</param>
    /// <param name="dialect">The dialect</param>
    /// <returns>The name, or null when the text is more than a name.</returns>
    internal static string? GetTableReference(string tableName, ISqlDialect? dialect)
    {
        return TableNameRegex.IsMatch(tableName) ? SqlSyntax.AutoBracketValid(tableName, dialect) : null;
    }

    private static bool IsSubquery(string expression, int openParen)
    {
        var index = openParen + 1;
        while (index < expression.Length && (char.IsWhiteSpace(expression[index]) || expression[index] == '(' ||
            (expression[index] is '-' or '/' &&
             SqlRegionScanner.TrySkipQuotesAndComments(expression, ref index, skipBracketIdentifiers: false))))
            index++;

        return IsWord(expression, index, "SELECT") || IsWord(expression, index, "WITH");
    }

    private static bool IsWord(string expression, int index, string word)
    {
        return string.Compare(expression, index, word, 0, word.Length, StringComparison.OrdinalIgnoreCase) == 0 &&
            (index + word.Length >= expression.Length || !IsIdentifierChar(expression[index + word.Length])) &&
            (index == 0 || !IsIdentifierChar(expression[index - 1]));
    }

    private static bool IsIdentifierChar(char c) => c == '_' || char.IsLetterOrDigit(c);

    /// <summary>
    /// Checks if a table or a query in the FROM of a subquery has the T0 alias. Deeper subqueries don't count.
    /// </summary>
    private static bool DeclaresT0(string expression, int openParen)
    {
        var depth = 0;
        for (var index = openParen; index < expression.Length; index++)
        {
            var c = expression[index];
            var start = index;
            if (c == '[' && !SqlRegionScanner.IsIndexer(expression, index) &&
                SqlRegionScanner.TryReadBracketedIdentifier(expression, ref index, out var bracketed))
            {
                if (string.Equals(bracketed, "T0", StringComparison.OrdinalIgnoreCase) && isAlias(start, index + 1))
                    return true;
                continue;
            }

            if (SqlRegionScanner.TrySkipQuotesAndComments(expression, ref index, skipBracketIdentifiers: false))
                continue;

            if (c == '(')
            {
                if (index != openParen && depth > 0 && IsSubquery(expression, index))
                    index = SkipParens(expression, index);
                else
                    depth++;
            }
            else if (c == ')')
            {
                if (--depth == 0)
                    return false;
            }
            else if (c is 't' or 'T' && IsWord(expression, index, "T0") && isAlias(start, index + 2))
                return true;
        }

        return false;

        bool isAlias(int start, int end) =>
            (start == 0 || expression[start - 1] != '.') &&
            (end >= expression.Length || expression[end] != '.');
    }

    private static int SkipParens(string expression, int index)
    {
        for (var depth = 0; index < expression.Length; index++)
        {
            if (SqlRegionScanner.TrySkipQuotesAndComments(expression, ref index, skipBracketIdentifiers: false))
                continue;

            if (expression[index] == '(')
                depth++;
            else if (expression[index] == ')' && --depth == 0)
                break;
        }

        return index;
    }
}
