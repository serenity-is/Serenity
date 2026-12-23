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
        ArgumentNullException.ThrowIfNull(expression);

        var sb = new StringBuilder();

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
                    char.ToLowerInvariant(expression[startIdent]) == 't')
                {
                    sb.Length -= 3;
                }

                startIdent = -1;
            }
            else
                startIdent = -1;
        }

        return sb.ToString();
    }
}
