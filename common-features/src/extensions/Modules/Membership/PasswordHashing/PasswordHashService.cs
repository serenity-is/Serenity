using Microsoft.AspNetCore.Identity;
using Serenity.Web.Providers;
using System.Security.Cryptography;

namespace Serenity.Extensions;

/// <summary>
/// The default <see cref="IPasswordHashService"/>, which makes the hashes with <see cref="PasswordHasher{TUser}"/> of
/// ASP.NET Core (PBKDF2 with HMAC-SHA512), see <see cref="MembershipSettings.PasswordHashIterations"/>. It also checks the
/// hashes of the earlier versions (SHA512), and asks to hash the password again for them.
/// </summary>
public class PasswordHashService : IPasswordHashService
{
    /// <summary>
    /// The value of the salt column for a hash that has its salt in it, as the column can't be empty.
    /// </summary>
    public const string SaltInHash = "pbkdf2";

    // the value of the salt column for a user without a password, e.g. one who signs in with an external account
    private const string NoPassword = "unassigned";

    // the lengths tell the formats apart, as the hasher throws for a text that is not a base64 one of its own
    private const int HashLength = 84;
    private const int LegacyHashLength = 86;
    // the format version of the hasher, the first byte of its hash
    private const string HashStart = "AQ";

    // the hasher has the type of a user only for its derived classes
    private static readonly object user = new();
    private readonly PasswordHasher<object> hasher;
    private readonly Lazy<string> dummyHash;

    /// <summary>
    /// Creates a new instance.
    /// </summary>
    /// <param name="options">The membership settings, with the number of rounds. The defaults when null.</param>
    public PasswordHashService(IOptions<MembershipSettings>? options = null)
    {
        hasher = new(Options.Create(new PasswordHasherOptions
        {
            IterationCount = (options?.Value ?? new()).PasswordHashIterations
        }));
        dummyHash = new(() => hasher.HashPassword(user, Guid.NewGuid().ToString()));
    }

    /// <inheritdoc/>
    public PasswordHashResult Hash(string password)
    {
        ArgumentException.ThrowIfNullOrEmpty(password);

        return new(hasher.HashPassword(user, password), SaltInHash);
    }

    /// <inheritdoc/>
    public PasswordVerification Verify(string? password, string? hash, string? salt)
    {
        if (string.IsNullOrEmpty(password))
            return PasswordVerification.Failed;

        if (!string.IsNullOrEmpty(hash) && !string.IsNullOrEmpty(salt) && salt != NoPassword)
        {
            if (hash.Length == HashLength && hash.StartsWith(HashStart, StringComparison.Ordinal))
            {
                // with another salt, it is a hash of the hash of an earlier version, which protects the password of a user
                // who didn't sign in since then
                var legacy = salt != SaltInHash;
                var result = VerifyHash(hash, legacy ? CalculateLegacyHash(password, salt) : password);
                return legacy && result == PasswordVerification.Success ? PasswordVerification.SuccessRehashNeeded : result;
            }

            if (hash.Length == LegacyHashLength && IsSame(CalculateLegacyHash(password, salt), hash))
                return PasswordVerification.SuccessRehashNeeded;
        }

        // the others are much faster than a hash that is made now, which would tell something about the user
        VerifyHash(dummyHash.Value, password);
        return PasswordVerification.Failed;
    }

    /// <summary>
    /// Calculates the hash that the earlier versions saved for a password.
    /// </summary>
    /// <param name="password">The password.</param>
    /// <param name="salt">The salt of the user.</param>
    protected virtual string CalculateLegacyHash(string password, string salt)
    {
        return SiteMembershipProvider.ComputeSHA512(password + salt);
    }

    private PasswordVerification VerifyHash(string hash, string password)
    {
        try
        {
            return hasher.VerifyHashedPassword(user, hash, password) switch
            {
                PasswordVerificationResult.Success => PasswordVerification.Success,
                PasswordVerificationResult.SuccessRehashNeeded => PasswordVerification.SuccessRehashNeeded,
                _ => PasswordVerification.Failed
            };
        }
        catch (FormatException)
        {
            return PasswordVerification.Failed;
        }
    }

    // in a time that doesn't depend on where they differ, and ignoring the case like the earlier versions did
    private static bool IsSame(string left, string right) => CryptographicOperations.FixedTimeEquals(
        Encoding.UTF8.GetBytes(left.ToUpperInvariant()), Encoding.UTF8.GetBytes(right.ToUpperInvariant()));
}
