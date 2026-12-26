namespace Serenity.Extensions;

/// <summary>
/// The limits of the preferences that users save, read from the "UserPreferences" section of the settings.
/// </summary>
[DefaultSectionKey(SectionKey)]
public class UserPreferenceOptions
{
    /// <summary>
    /// The default section key in appsettings.json
    /// </summary>
    public const string SectionKey = "UserPreferences";

    /// <summary>
    /// The most characters a preference can have. Defaults to 1,000,000. Zero or less is no limit.
    /// </summary>
    public int MaxValueLength { get; set; } = 1_000_000;

    /// <summary>
    /// The most preferences a user can have. Defaults to 1,000. Zero or less is no limit.
    /// </summary>
    public int MaxCountPerUser { get; set; } = 1_000;
}
