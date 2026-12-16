namespace Serenity.Extensions;

/// <summary>
/// Local text keys for the set password form.
/// </summary>
[NestedLocalTexts(Prefix = "Forms.Membership.SetPassword.")]
public static class SetPasswordFormTexts
{
    public static readonly LocalText ElevatedActionsMessage = "You must set a password for your account before performing sensitive actions.";
    public static readonly LocalText EmailSentMessage = "We have sent you an email with password reset instructions.";
    public static readonly LocalText EmailToSetPasswordMessage = "Your account doesn't have a password yet. Click the button below to receive an email with instructions for setting one.";
    public static readonly LocalText PageTitle = "Set Password";
    public static readonly LocalText SendEmailButton = "Send email to reset password";
}