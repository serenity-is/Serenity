namespace Serene.Membership;

[NestedLocalTexts(Prefix = "Validation.")]
public static class MembershipValidationTexts
{
    public static readonly LocalText AuthenticationError = "Invalid username or password!";
    public static readonly LocalText CurrentPasswordMismatch = "Your current password is incorrect.";
    public static readonly LocalText MinRequiredPasswordLength = "Entered password doesn't have enough characters (min {0})!";
    public static readonly LocalText PasswordConfirmMismatch = "The passwords entered doesn't match!";
    public static readonly LocalText InvalidResetToken = "Your token to reset your password is invalid or has expired!";
    public static readonly LocalText InvalidActivateToken = "Your account activation token is invalid or has expired.";
    public static readonly LocalText EmailInUse = "This email address is already in use.";
    public static readonly LocalText EmailConfirm = "The email addresses do not match.";
}