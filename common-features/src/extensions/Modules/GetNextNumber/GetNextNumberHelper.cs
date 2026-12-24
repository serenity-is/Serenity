namespace Serenity.Extensions;

/// <summary>
/// Helper for generating the next number in a sequence with a prefix.
/// </summary>
public static class GetNextNumberHelper
{
    private const int MaxLength = 100;

    /// <summary>
    /// Gets the next number for the specified field based on the request prefix and length.
    /// </summary>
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

        var max = connection.Query<string>(new SqlQuery()
            .From(field.Fields)
            .Select(Sql.Max(field.Expression))
            .Where(
                field.StartsWith(prefix) &&
                field >= prefix.PadRight(request.Length, '0') &&
                field <= prefix.PadRight(request.Length, '9')))
            .FirstOrDefault();

        var response = new GetNextNumberResponse
        {
            Number = max == null ||
            !long.TryParse(max[prefix.Length..], out long l) ? 1 : l + 1
        };

        response.Serial = prefix + response.Number.ToString(CultureInfo.InvariantCulture)
            .PadLeft(request.Length - prefix.Length, '0');

        return response;
    }
}