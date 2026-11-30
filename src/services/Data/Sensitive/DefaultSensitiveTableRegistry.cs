namespace Serenity.Data;

/// <summary>
/// The default <see cref="ISensitiveTableRegistry"/>, with the tables of the rows with <see cref="SensitiveTableAttribute"/>
/// and the patterns of the <see cref="SensitiveTablesAttribute"/>s of the assemblies of the type source. A pattern
/// without a schema matches a table in the default schema (dbo, public) or in a database without schemas, case
/// insensitively.
/// </summary>
public class DefaultSensitiveTableRegistry : ISensitiveTableRegistry
{
    /// <summary>
    /// The schemas that a pattern without a schema matches, besides none.
    /// </summary>
    public static readonly IReadOnlySet<string> DefaultSchemas = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "dbo", "public" };

    private readonly (SensitiveTablePattern Pattern, Regex Name)[] patterns;

    /// <summary>
    /// Creates the registry of the rows and the assemblies of a type source.
    /// </summary>
    /// <param name="typeSource">The type source.</param>
    public DefaultSensitiveTableRegistry(ITypeSource typeSource)
        : this(Collect(typeSource ?? throw new ArgumentNullException(nameof(typeSource))))
    {
    }

    /// <summary>
    /// Creates a registry of some patterns, e.g. for a test.
    /// </summary>
    /// <param name="patterns">The patterns, e.g. "aud_*" or "dbo.Users".</param>
    public static DefaultSensitiveTableRegistry FromPatterns(IEnumerable<string> patterns) => new(patterns);

    /// <summary>
    /// Creates a registry of some patterns. It is not public, as the dependency injection would not know which of the
    /// constructors to use.
    /// </summary>
    /// <param name="patterns">The patterns, e.g. "aud_*" or "dbo.Users".</param>
    protected DefaultSensitiveTableRegistry(IEnumerable<string> patterns)
    {
        ArgumentNullException.ThrowIfNull(patterns);
        this.patterns = [.. patterns
            .Select(SensitiveTablePattern.Parse)
            .Where(x => x != null)
            .Select(x => x!)
            .Distinct()
            .Select(x => (x, new Regex("^" + Regex.Escape(x.Name)
                .Replace(@"\*", ".*", StringComparison.Ordinal)
                .Replace(@"\?", ".", StringComparison.Ordinal) + "$",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)))];
    }

    private static IEnumerable<string> Collect(ITypeSource typeSource)
    {
        foreach (var attr in typeSource.GetAssemblyAttributes<SensitiveTablesAttribute>())
            foreach (var pattern in attr.Patterns)
                yield return pattern;

        foreach (var type in typeSource.GetTypesWithAttribute(typeof(SensitiveTableAttribute)))
        {
            if (!typeof(IRow).IsAssignableFrom(type) || type.IsAbstract || type.GetConstructor(Type.EmptyTypes) == null)
                continue;

            if (Activator.CreateInstance(type) is IRow row && !string.IsNullOrEmpty(row.Table))
                yield return row.Table;
        }
    }

    /// <inheritdoc/>
    public IReadOnlyList<SensitiveTablePattern> Patterns => [.. patterns.Select(x => x.Pattern)];

    /// <inheritdoc/>
    public bool IsSensitive(string? schema, string table)
    {
        if (string.IsNullOrEmpty(table))
            return false;

        foreach (var (pattern, name) in patterns)
        {
            if (pattern.Schema == null)
            {
                if (!string.IsNullOrEmpty(schema) && !DefaultSchemas.Contains(schema))
                    continue;
            }
            else if (!string.Equals(pattern.Schema, schema, StringComparison.OrdinalIgnoreCase))
                continue;

            if (name.IsMatch(table))
                return true;
        }

        return false;
    }
}
