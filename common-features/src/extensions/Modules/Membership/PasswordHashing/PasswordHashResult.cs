namespace Serenity.Extensions;

/// <summary>
/// The values that are saved for the password of a user, see <see cref="IPasswordRow"/>.
/// </summary>
/// <param name="Hash">The value of the hash column.</param>
/// <param name="Salt">The value of the salt column.</param>
public readonly record struct PasswordHashResult(string Hash, string Salt);
