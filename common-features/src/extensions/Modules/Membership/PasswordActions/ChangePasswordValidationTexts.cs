namespace Serenity.Extensions;

/// <summary>
/// Local text keys for change password validation.
/// </summary>
[NestedLocalTexts(Prefix = "Validation.")]
public static class ChangePasswordValidationTexts
{
    public static readonly LocalText InvalidResetToken = "Your token to reset your password is invalid or has expired!";
    public static readonly LocalText NewPasswordSameAsOld = "The new password must be different from the current one.";
    public static readonly LocalText PasswordManagedByDirectory = "You sign in with the password of your organization, so it can't be changed here.";
    public static readonly LocalText UserPasswordNotChangeable = "The password of this user can't be changed here, as it isn't managed by this application.";
    public static readonly LocalText PasswordConfirmMismatch = "The passwords you entered don't match!";
}