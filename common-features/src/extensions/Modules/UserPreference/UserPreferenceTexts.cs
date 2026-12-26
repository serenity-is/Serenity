namespace Serenity.Extensions;

/// <summary>
/// The messages of the user preferences.
/// </summary>
[NestedLocalTexts(Prefix = "Validation.UserPreference.")]
public static class UserPreferenceTexts
{
    /// <summary>The value has more characters than allowed.</summary>
    public static readonly LocalText ValueTooLong = "The preference can't be saved, as it has more than {0} characters.";

    /// <summary>The user has more preferences than allowed.</summary>
    public static readonly LocalText TooMany = "The preference can't be saved, as you already have {0} preferences.";
}
