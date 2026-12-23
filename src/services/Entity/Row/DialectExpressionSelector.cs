namespace Serenity.Data;

/// <summary>
/// Selects field expressions based on dialect
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="DialectExpressionSelector"/> class.
/// </remarks>
/// <param name="dialect">The dialect.</param>
/// <exception cref="ArgumentNullException">dialect</exception>
public class DialectExpressionSelector(ISqlDialect dialect)
{
    private readonly ISqlDialect dialect = dialect ?? throw new ArgumentNullException(nameof(dialect));
    private readonly string dialectServerType = dialect.ServerType;
    private readonly string dialectTypeName = dialect.GetType().Name;

    private bool IsMatch(string dialect)
    {
        if (string.IsNullOrEmpty(dialect))
            return false;

        if (dialect[0] == '!')
        {
            dialect = dialect[1..];
            return dialect.Length > 0 && !IsMatch(dialect);
        }

        return dialectServerType.StartsWith(dialect, StringComparison.OrdinalIgnoreCase) ||
            dialectTypeName.StartsWith(dialect, StringComparison.OrdinalIgnoreCase);
    }

    // a dialect that is named comes before the negated ones, and the longest text is the best in both
    private static int GetRank(string dialect)
    {
        return dialect[0] == '!' ? dialect.Length : NamedDialectRank + dialect.Length;
    }

    private const int NamedDialectRank = 10000;

    /// <summary>
    /// Gets the best matching attribute for the current dialect.
    /// </summary>
    /// <typeparam name="TAttribute">The type of the attribute.</typeparam>
    /// <param name="attributes">The expressions.</param>
    /// <param name="getDialect">The get dialect.</param>
    /// <returns>The best matching attribute, or <c>null</c> if none match.</returns>
    public TAttribute? GetBestMatch<TAttribute>(IEnumerable<TAttribute> attributes, 
        Func<TAttribute, string?> getDialect)
        where TAttribute: class
    {
        var st = dialectServerType;
        var tn = dialectTypeName;

        var matches = attributes.Select(attr =>
        {
            var d = getDialect(attr);

            if (string.IsNullOrEmpty(d))
                return (attr, 0);

            if (!d.Contains(',', StringComparison.Ordinal))
                return IsMatch(d) ? (attr, GetRank(d)) : (null, 0);

            bool negate = d.StartsWith('!');
            if (negate)
                d = d[1..];

            var m = d.Split(comma, StringSplitOptions.RemoveEmptyEntries)
                .Select(z => z.Trim())
                .Where(IsMatch);

            if (negate)
            {
                if (m.Any())
                    return (null, 0);

                return (attr, d.Length + 1);
            }

            return m.OrderByDescending(GetRank)
                .Select(z => (attr, GetRank(z)))
                .FirstOrDefault();

        }).Where(x => x.attr != null);

        var count = matches.Count();

        if (count == 0)
            return null;

        if (count == 1)
            return matches.First().attr!;

        if (matches.Select(x => getDialect(x.attr!)!).Distinct().Count() == count)
            return matches.OrderByDescending(x => x.Item2).First().attr!;

        var duplicate = matches.GroupBy(x => getDialect(x.attr!)!)
            .Where(x => x.Count() > 1)
            .First();

        throw new AmbiguousMatchException(string.Format(
            "There are multiple attributes matching the dialect: {0}",
            duplicate.Key.TrimToNull() ?? "<null>"));
    }

    private static readonly char[] comma = [','];

    /// <summary>
    /// Gets the dialect used for this expression selector
    /// </summary>
    public ISqlDialect Dialect { get; } = dialect ?? throw new ArgumentNullException(nameof(dialect));
}