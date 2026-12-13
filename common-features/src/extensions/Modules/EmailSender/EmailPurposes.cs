namespace Serenity.Extensions;

/// <summary>
/// What the emails the framework sends are for, for <see cref="EmailSendOptions.Purpose"/>. These stay the same when the
/// templates the emails are rendered from change.
/// </summary>
public static class EmailPurposes
{
    /// <summary>The email that tells a user that the account changed, e.g. the password.</summary>
    public const string AccountChanged = "AccountChanged";

    /// <summary>The email with the link to reset the password.</summary>
    public const string PasswordReset = "PasswordReset";

    /// <summary>The email with the link to activate a new account.</summary>
    public const string Activation = "Activation";

    /// <summary>The email with the invitation to sign up.</summary>
    public const string Invitation = "Invitation";

    /// <summary>The email with a code for two-factor authentication.</summary>
    public const string TwoFactorCode = "TwoFactorCode";

    /// <summary>The email of a scheduled report.</summary>
    public const string ReportSchedule = "ReportSchedule";

    /// <summary>The email with the new and regressed issues of the exception log.</summary>
    public const string ExceptionLogNotification = "ExceptionLogNotification";

    /// <summary>The email of a notification that the user did not read in the application.</summary>
    public const string Notification = "Notification";
}
