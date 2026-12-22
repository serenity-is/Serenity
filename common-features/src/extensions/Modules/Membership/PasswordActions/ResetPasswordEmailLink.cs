namespace Serenity.Extensions;

/// <summary>
/// The link of a user in the reset password email.
/// </summary>
public class ResetPasswordEmailLink
{
    /// <summary>
    /// The username, which tells the links apart when several users share the email address.
    /// </summary>
    public string? Username { get; set; }

    /// <summary>
    /// The reset password link of the user.
    /// </summary>
    public string? ResetLink { get; set; }
}
