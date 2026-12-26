namespace Serenity.Extensions;

/// <summary>
/// Helper for generating the next number in a sequence with a prefix.
/// </summary>
public static class GetNextNumberHelper
{
    private const int MaxLength = 100;

    /// <summary>
    /// How many of the last values are looked at to find the last number, as some of them may not be a number.
    /// </summary>
    private const int LastValues = 100;

    /// <summary>
    /// How many more values are looked at with each query when none of the last ones is a number.
    /// </summary>
    private const int MoreValues = 1000;

    /// <summary>
    /// Gets the next number for the specified field based on the request prefix and length.
    /// </summary>
    /// <remarks>
    /// The number is not reserved: two users that ask at the same time get the same one, so the field should have a unique
    /// index, or the number should be given while the record is saved.
    /// </remarks>
    /// <param name="connection">The database connection.</param>
    /// <param name="request">The request containing the prefix and length.</param>
    /// <param name="field">The field to query for the maximum existing number.</param>
    /// <returns>The next number and its serial representation.</returns>
    /// <exception cref="ValidationError">The requested length is shorter than the prefix, or longer than 100.</exception>
    public static GetNextNumberResponse GetNextNumber(IDbConnection connection, 
        GetNextNumberRequest request, Field field)
    {
        var prefix = request.Prefix ?? "";

        // the length comes from the client, and texts of this length are created below
        if (request.Length < prefix.Length || request.Length > MaxLength)
            throw DataValidation.ArgumentOutOfRange(nameof(request.Length), localizer: null);

        // without the spaces that a column with a fixed size adds
        List<string> GetValues(BaseCriteria criteria, int skip = 0, int take = LastValues) => [.. connection.Query<string?>(new SqlQuery()
            .From(field.Fields)
            .Select(field.Expression, "Value")
            .Where(criteria)
            .OrderBy(field.Expression, desc: true)
            .Skip(skip)
            .Take(take)).Select(x => (x ?? "").TrimEnd(' '))];

        // null when there is none
        long? GetLastNumber(BaseCriteria criteria, int minLength)
        {
            for (int skip = 0, take = LastValues; ; skip += take, take = MoreValues)
            {
                var values = GetValues(criteria, skip, take);
                var last = values
                    .Where(x => x.Length >= minLength && x.Length > prefix.Length)
                    .Select(x => long.TryParse(x.AsSpan(prefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var number) &&
                        number < long.MaxValue ? number : (long?)null)
                    .Max();
                if (last != null || values.Count < take)
                    return last;
            }
        }

        var last = GetLastNumber(
            field.StartsWith(prefix) &&
            field >= prefix.PadRight(request.Length, '0') &&
            field <= prefix.PadRight(request.Length, '9'), 0);

        // the numbers with more digits, e.g. C10000 after C9999, come before the others in the order of texts
        for (var length = request.Length + 1; length <= prefix.Length + 18; length++)
        {
            var longer = GetLastNumber(field.LikeEscaped(Criteria.EscapeLikeWildcards(prefix) +
                new string('_', length - prefix.Length)), length);
            if (longer is null)
                break;
            last = Math.Max(last ?? 0, longer.Value);
        }

        var response = new GetNextNumberResponse { Number = last ?? 0 };
        do
        {
            response.Number++;
            response.Serial = prefix + response.Number.ToString(CultureInfo.InvariantCulture)
                .PadLeft(request.Length - prefix.Length, '0');
        }
        // only when the last number was not among the values that were looked at
        while (GetValues(field == response.Serial).Any(x => string.Equals(x, response.Serial, StringComparison.OrdinalIgnoreCase)));

        return response;
    }
}