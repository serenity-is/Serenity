namespace Serenity.ComponentModel;

/// <summary>
/// Puts the column of a property in a group of columns, which has a header of its own over the headers of its columns. Adjacent
/// columns in the same group share the header, so set it on each of them, with the same name.
/// </summary>
/// <remarks>
/// The name is also the title of the group, which can be translated with the <c>ColumnGroups.{Name}</c> key of the columns class,
/// e.g. <c>Columns.Northwind.Order.ColumnGroups.Shipping</c>. The other properties are optional, and are only needed on one of the
/// columns of the group.
/// </remarks>
/// <example>
/// <code>
/// [ColumnGroup("Shipping", Hint = "Where the order is sent")]
/// public string ShipCity { get; set; }
/// [ColumnGroup("Shipping")]
/// public string ShipCountry { get; set; }
///
/// [ColumnGroup("2026/Q1")]                        // a group in another one
/// [ColumnGroup("Shipping", UntilNext = true)]     // also for the columns after it
/// [ColumnGroup(null)]                             // not in a group, ends a prior one with UntilNext
/// </code>
/// </example>
/// <param name="name">The name of the group, or its path, with the names separated by slashes, if it is in other groups. It is
/// <c>null</c> for no group.</param>
[AttributeUsage(AttributeTargets.Property, AllowMultiple = false)]
public class ColumnGroupAttribute(string? name) : Attribute, IHasTextKey
{
    /// <summary>
    /// The prefix of the implied local text keys of the groups.
    /// </summary>
    public const string TextKeyPrefix = "ColumnGroups.";

    /// <summary>
    /// The suffix of the implied local text keys of the hints of the groups.
    /// </summary>
    public const string HintSuffix = "_Hint";

    /// <summary>
    /// Gets the name of the group, or its path if it is in other groups, e.g. "2026/Q1".
    /// </summary>
    public string? Name { get; } = name;

    /// <summary>
    /// Gets or sets the title of the group, if it is not the same as its name.
    /// </summary>
    public string? Title { get; set; }

    /// <summary>
    /// Gets or sets the local text key of the title, if it is not the implied one.
    /// </summary>
    public string? TextKey { get; set => field = value ?? throw new ArgumentNullException(nameof(value)); }

    /// <summary>
    /// Gets or sets the tooltip of the header of the group.
    /// </summary>
    public string? Hint { get; set; }

    /// <summary>
    /// Gets or sets the CSS class of the header of the group.
    /// </summary>
    public string? HeaderCssClass { get; set; }

    /// <summary>
    /// Gets or sets whether the columns after this one are also in the group, until the next one with this attribute.
    /// </summary>
    public bool UntilNext { get; set; }

    /// <summary>
    /// Gets the paths of the groups that the column is in, from the outermost one, e.g. "2026" and "2026/Q1".
    /// </summary>
    public IReadOnlyList<string> GetPaths()
    {
        var names = (Name ?? "").Split('/').Select(x => x.Trim()).Where(x => x.Length > 0).ToArray();
        return [.. names.Select((_, i) => string.Join("/", names.Take(i + 1)))];
    }

    /// <summary>
    /// Gets the title of a group that is not set, which is the last name in its path.
    /// </summary>
    /// <param name="path">The path of the group.</param>
    public static string GetDefaultTitle(string path) => path[(path.LastIndexOf('/') + 1)..];

    /// <summary>
    /// Gets the last part of the implied local text key of a group, after the prefix of its columns class,
    /// e.g. "ColumnGroups.2026/Q1". It has the slashes of the path, like the keys of the navigation, as a key with dots would be under the
    /// one of the outer group, which a JSON file with nested keys can't have.
    /// </summary>
    /// <param name="path">The path of the group.</param>
    public static string GetTextKeySuffix(string path) => TextKeyPrefix + path;
}
