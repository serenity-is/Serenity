namespace Serenity.Extensions;

/// <summary>
/// Local text keys for the reset password form.
/// </summary>
[NestedLocalTexts(Prefix = "Forms.Membership.ResetPassword.")]
public static class ResetPasswordFormTexts
{
    public static readonly LocalText EmailSubject = "Reset Your Password";
    public static readonly LocalText FormTitle = "Reset Password";
    public static readonly LocalText SubmitButton = "Reset Password";
    public static readonly LocalText Success = "Your password has been changed. Please sign in with your new password.";
}