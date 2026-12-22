namespace Serenity.Extensions;

/// <summary>
/// Decides whether a user can change or reset the password in the application, which the password pages ask, e.g. one that
/// refuses the users of a directory, whose password is only copied from there, so a change here would soon be lost. See
/// <see cref="PasswordChangePolicyExtensions.GetPasswordChangeDenial(IServiceProvider, IUserDefinition?)"/>.
/// </summary>
public interface IPasswordChangePolicy
{
    /// <summary>
    /// Gets why the user can't change the password here, or null when the user can.
    /// </summary>
    /// <param name="user">The user.</param>
    /// <returns>The message, or null.</returns>
    string? GetDenial(IUserDefinition user);
}
