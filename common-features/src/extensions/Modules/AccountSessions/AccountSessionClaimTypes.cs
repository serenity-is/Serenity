using System.Globalization;
using System.Security.Claims;

namespace Serenity.Extensions;

/// <summary>
/// The claims of the sessions of the users, see <c>AddAccountSessions</c>.
/// </summary>
public static class AccountSessionClaimTypes
{
    /// <summary>The claim of a sign-in cookie with the ID of its session.</summary>
    public const string SessionId = ClaimTypes.Sid;

    /// <summary>
    /// The claim of a sign-in cookie with the time the user signed in, as UTC ticks. Unlike the time that the cookie was
    /// issued, it stays the same when the cookie is renewed, or the user returns from an impersonation.
    /// </summary>
    public const string SignInTime = "s-signin-time";

    /// <summary>
    /// Gets the time that a signed-in user signed in, or null when it is not known, e.g. for a cookie of an earlier version.
    /// </summary>
    /// <param name="user">The user.</param>
    public static DateTime? GetSignInTime(this ClaimsPrincipal? user) =>
        user?.Identity?.IsAuthenticated == true &&
        long.TryParse(user.FindFirst(SignInTime)?.Value, NumberStyles.None, CultureInfo.InvariantCulture, out var ticks) &&
        ticks <= DateTime.MaxValue.Ticks ? new DateTime(ticks, DateTimeKind.Utc) : null;

    /// <summary>
    /// Gets the ID of the session of a signed-in user, or null.
    /// </summary>
    /// <param name="user">The user.</param>
    public static string? GetSessionId(this ClaimsPrincipal? user) =>
        user?.Identity?.IsAuthenticated == true ? user.FindFirst(SessionId)?.Value : null;
}
