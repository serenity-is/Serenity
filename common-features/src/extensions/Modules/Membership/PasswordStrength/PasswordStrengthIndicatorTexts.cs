namespace Serenity.Extensions;

/// <summary>
/// The texts of the rules and the strength that are shown while a new password is typed, see
/// PasswordStrengthIndicator.tsx. The pages that need them, e.g. sign up, are open to anonymous users.
/// </summary>
[NestedLocalTexts(Prefix = "Controls.PasswordStrength.")]
public static class PasswordStrengthIndicatorTexts
{
#pragma warning disable CS1591 // the texts say what they are
    public static readonly LocalText Rules = "The password needs";
    public static readonly LocalText MinLength = "At least {0} characters";
    public static readonly LocalText Uppercase = "An uppercase letter (A–Z)";
    public static readonly LocalText Lowercase = "A lowercase letter (a–z)";
    public static readonly LocalText Digit = "A digit (0–9)";
    public static readonly LocalText Symbol = "A symbol, e.g. ! or #";
    public static readonly LocalText Confirmed = "Both passwords match";
    public static readonly LocalText RuleMet = "done";
    public static readonly LocalText RuleNotMet = "missing";
    public static readonly LocalText Strength = "Strength: {0}";
    public static readonly LocalText Weak = "Weak";
    public static readonly LocalText Fair = "Fair";
    public static readonly LocalText Good = "Good";
    public static readonly LocalText Strong = "Strong";
#pragma warning restore CS1591
}
