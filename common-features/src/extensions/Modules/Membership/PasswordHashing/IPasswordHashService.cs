namespace Serenity.Extensions;

/// <summary>
/// Hashes the passwords of the users, and checks a password against the hash of a user. When it is registered, see
/// <c>AddPasswordHashing</c>, the password pages of this package write the hashes with it, so the
/// <see cref="IUserPasswordValidator"/> of the application must check them with it too.
/// </summary>
public interface IPasswordHashService
{
    /// <summary>
    /// Hashes a password, with a new random salt each time.
    /// </summary>
    /// <param name="password">The password.</param>
    /// <returns>The values for the hash and salt columns of the user.</returns>
    PasswordHashResult Hash(string password);

    /// <summary>
    /// Checks a password against the values of the user. It takes about the same time for a user without a password, or
    /// when there is no user, whose values are given as null, so the time doesn't tell which users there are.
    /// </summary>
    /// <param name="password">The password that is typed.</param>
    /// <param name="hash">The value of the hash column.</param>
    /// <param name="salt">The value of the salt column.</param>
    PasswordVerification Verify(string? password, string? hash, string? salt);
}
