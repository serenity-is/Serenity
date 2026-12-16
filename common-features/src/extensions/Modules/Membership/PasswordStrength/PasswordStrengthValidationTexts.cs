namespace Serenity.Extensions;

/// <summary>
/// Local text keys for password strength validation.
/// </summary>
[NestedLocalTexts(Prefix = "Validation.")]
public static class PasswordStrengthValidationTexts
{
    public static readonly LocalText MinRequiredPasswordLength = "The password must contain at least {0} characters.";
    public static readonly LocalText PasswordStrengthRequireDigit = "Password must contain a digit (0-9).";
    public static readonly LocalText PasswordStrengthRequireLowercase = "The password must contain at least one lowercase letter (a–z).";
    public static readonly LocalText PasswordStrengthRequireUppercase = "The password must contain at least one uppercase letter (A–Z).";
    public static readonly LocalText PasswordStrengthRequireNonAlphanumeric = "Password must contain a non-alphanumeric character.";
}