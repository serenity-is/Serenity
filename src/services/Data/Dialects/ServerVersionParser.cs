using System.Text.RegularExpressions;

namespace Serenity.Data;

/// <summary>
/// Reads the version of a database server from a text, e.g. the ServerVersion of a connection or a connection setting,
/// see <see cref="ISqlDialect.ServerVersion"/>.
/// </summary>
public static partial class ServerVersionParser
{
    /// <summary>
    /// The value of the ServerVersion connection setting that reads the version from the server, when a connection is
    /// opened for the first time.
    /// </summary>
    public const string Auto = "auto";

    /// <summary>
    /// Reads the first version in a text, e.g. 8.0.36 of "8.0.36", 3.0.10.33601 of "WI-V3.0.10.33601 Firebird 3.0", or
    /// 10.6.12 of "5.5.5-10.6.12-MariaDB", which MariaDB gives through the protocol of MySQL. A single number, e.g. "8",
    /// is 8.0.
    /// </summary>
    /// <param name="text">The text.</param>
    /// <returns>The version, or null when the text has none.</returns>
    public static Version? Parse(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return null;

        var match = MariaDbVersion().Match(text);
        if (!match.Success)
            match = AnyVersion().Match(text);
        if (!match.Success)
            return null;

        var value = match.Groups[1].Value;
        if (!value.Contains('.', StringComparison.Ordinal))
            value += ".0";
        return Version.TryParse(value, out var version) ? version : null;
    }

    /// <summary>
    /// Gets a value indicating whether a ServerVersion setting is <see cref="Auto"/>.
    /// </summary>
    /// <param name="setting">The setting.</param>
    public static bool IsAuto(string? setting) =>
        string.Equals(setting?.Trim(), Auto, StringComparison.OrdinalIgnoreCase);

    [GeneratedRegex(@"(\d+(?:\.\d+){0,3})-MariaDB", RegexOptions.IgnoreCase)]
    private static partial Regex MariaDbVersion();

    [GeneratedRegex(@"(\d+(?:\.\d+){0,3})")]
    private static partial Regex AnyVersion();
}
