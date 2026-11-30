namespace Serenity.Data;

/// <summary>
/// A name or a pattern of sensitive tables, see <see cref="ISensitiveTableRegistry"/>.
/// </summary>
/// <param name="Schema">The schema, or null for the default schema (dbo, public) or a database without schemas.</param>
/// <param name="Name">The table name, which may have the wildcards * and ?.</param>
public sealed record SensitiveTablePattern(string? Schema, string Name)
{
    /// <summary>
    /// Parses a pattern, e.g. "aud_*", "dbo.Users" or "[sales].[Payments]".
    /// </summary>
    /// <param name="pattern">The pattern.</param>
    /// <returns>The pattern, or null for an empty one.</returns>
    public static SensitiveTablePattern? Parse(string? pattern)
    {
        if (string.IsNullOrWhiteSpace(pattern))
            return null;

        static string Unquote(string s) => s.Trim().Trim('[', ']', '"', '`');

        var parts = pattern.Trim().Split('.');
        var name = Unquote(parts[^1]);
        if (name.Length == 0)
            return null;

        var schema = parts.Length > 1 ? Unquote(parts[^2]) : null;
        return new SensitiveTablePattern(string.IsNullOrEmpty(schema) ? null : schema, name);
    }

    /// <inheritdoc/>
    public override string ToString() => Schema == null ? Name : Schema + "." + Name;
}
