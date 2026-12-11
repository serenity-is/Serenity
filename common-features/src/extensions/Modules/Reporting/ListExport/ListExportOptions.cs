namespace Serenity.Reporting;

/// <summary>
/// Options of <see cref="ListExportFilter"/>, which turns a List call into an Excel or CSV file, read from the
/// "ListExport" section of the settings.
/// </summary>
[DefaultSectionKey(SectionKey)]
public class ListExportOptions
{
    /// <summary>
    /// The default section key in appsettings.json
    /// </summary>
    public const string SectionKey = "ListExport";

    /// <summary>
    /// Whether List calls can be exported. When false, a List call that asks for an export is refused. Defaults to
    /// true. An endpoint or an action can turn it off for itself with <see cref="ListExportAttribute"/>.
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// The most rows an export can have, as an export that is larger than that is refused rather than cut. Defaults
    /// to 100,000. Zero or less is no limit.
    /// </summary>
    public int MaxRows { get; set; } = 100_000;

    /// <summary>
    /// A permission that any export requires, in addition to the ones of the List call and of its columns. None
    /// by default.
    /// </summary>
    public string? Permission { get; set; }
}
