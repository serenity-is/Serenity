
namespace Serenity.Extensions;

/// <summary>
/// The model for the reset password email.
/// </summary>
public class ResetPasswordEmailModel
{
    /// <summary>
    /// The display name of the user.
    /// </summary>
    public string? DisplayName { get; set; }
    /// <summary>
    /// The reset password link to include in the email, which is the first one of <see cref="Links"/>.
    /// </summary>
    public string? ResetLink { get; set; }
    /// <summary>
    /// The links of the users with the email address, more than one when they share it.
    /// </summary>
    public IReadOnlyList<ResetPasswordEmailLink> Links { get; set; } = [];
    /// <summary>
    /// The hours that the link works, see <c>ResetPasswordTokenLifetime</c> of the page.
    /// </summary>
    public double LinkHours { get; set; } = 3;
}