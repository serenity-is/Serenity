namespace Serenity.Demo.Northwind;

/// <summary>
/// A navigation link of a sample page, which is also listed in the samples page with its description. The topic of the
/// sample is the menu that it is in, e.g. "Samples/Editors".
/// </summary>
[AttributeUsage(AttributeTargets.Assembly, AllowMultiple = true)]
public class SampleLinkAttribute(int order, string path, Type controller, string action = "Index")
    : NavigationLinkAttribute(order, path, controller, action: action)
{
    /// <summary>
    /// The number of minor versions, including the current one, that a sample is shown as new for.
    /// </summary>
    public const int NewForVersions = 5;

    private string? since;

    /// <summary>
    /// What the sample shows, in a sentence.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// The version that the sample was added in, e.g. "10.18". The sample has the badge of the new ones in the menu and
    /// in the samples page for a few versions, see <see cref="NewForVersions"/>.
    /// </summary>
    public string? Since
    {
        get => since;
        set
        {
            since = value;
            ItemClass = IsNew ? "hot" : null;
        }
    }

    /// <summary>
    /// The edition that the sample is only available in, e.g. "StartSharp".
    /// </summary>
    public string? Edition { get; protected set; }

    /// <summary>
    /// Whether the sample was added recently.
    /// </summary>
    public bool IsNew => IsNewIn(since, typeof(SampleLinkAttribute).Assembly.GetName().Version);

    /// <summary>
    /// Returns true if something that was added in a version is still new in the current one.
    /// </summary>
    /// <param name="since">The version it was added in, e.g. "10.18".</param>
    /// <param name="current">The current version.</param>
    public static bool IsNewIn(string? since, Version? current)
    {
        if (current is null || !Version.TryParse(since, out var added))
            return false;

        return added.Major > current.Major ||
            (added.Major == current.Major && added.Minor > current.Minor - NewForVersions);
    }
}
