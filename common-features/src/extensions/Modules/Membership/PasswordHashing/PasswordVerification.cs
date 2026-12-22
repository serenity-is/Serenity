namespace Serenity.Extensions;

/// <summary>
/// The result of checking a password, see <see cref="IPasswordHashService.Verify"/>.
/// </summary>
public enum PasswordVerification
{
    /// <summary>The password is wrong, or the user has no password.</summary>
    Failed,
    /// <summary>The password is right.</summary>
    Success,
    /// <summary>
    /// The password is right, but its hash is weaker than the ones made now, so it should be hashed again and saved.
    /// </summary>
    SuccessRehashNeeded
}
