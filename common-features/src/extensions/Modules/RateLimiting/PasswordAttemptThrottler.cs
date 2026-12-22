using Microsoft.Extensions.Caching.Memory;
using System.Net;

namespace Serenity.Extensions;

/// <summary>
/// Limits the wrong passwords that are tried for a username, mainly for each client address, so someone who tries many of
/// them doesn't lock the user out at the other addresses. A higher limit for the username, whatever the address is, slows
/// down the ones who have many addresses.
/// </summary>
public class PasswordAttemptThrottler
{
    /// <summary>
    /// The default limit for a username from the same address.
    /// </summary>
    public const int DefaultClientLimit = 50;

    /// <summary>
    /// The default limit for a username from all the addresses.
    /// </summary>
    public const int DefaultUserLimit = 500;

    private readonly Throttler client;
    private readonly Throttler user;

    /// <summary>
    /// Creates a new instance.
    /// </summary>
    /// <param name="cache">The memory cache that has the counts.</param>
    /// <param name="username">The username that the password is tried for, in any casing.</param>
    /// <param name="address">The address of the client. When it is null, all such attempts are counted as from one client.</param>
    /// <param name="clientLimit">The limit for the username from the same address.</param>
    /// <param name="userLimit">The limit for the username from all the addresses.</param>
    /// <param name="duration">The time that the attempts are counted in, 30 minutes when null.</param>
    public PasswordAttemptThrottler(IMemoryCache cache, string username, IPAddress? address,
        int clientLimit = DefaultClientLimit, int userLimit = DefaultUserLimit, TimeSpan? duration = null)
    {
        ArgumentNullException.ThrowIfNull(cache);
        ArgumentException.ThrowIfNullOrEmpty(username);

        var normalized = BaseUserRetrieveService.NormalizeUsername(username);
        var window = duration ?? TimeSpan.FromMinutes(30);
        // the address is first, as a username can have any character, so one can't be the key of another username
        client = new(cache, "ValidateUserFrom:" + ClientAddressKey.Get(address) + "|" + normalized, window, clientLimit);
        user = new(cache, "ValidateUser:" + normalized, window, userLimit);
    }

    /// <summary>
    /// Counts an attempt, which must be done before the password is checked.
    /// </summary>
    /// <returns>False if the password must not be checked, as a limit is exceeded.</returns>
    public bool Check()
    {
        // an attempt over the limit of its address is not counted for the username, else one address could use it all up
        return client.Check() && user.Check();
    }

    /// <summary>
    /// Clears the counts of the username, for this address and for all of them together, after a right password.
    /// </summary>
    public void Reset()
    {
        client.Reset();
        user.Reset();
    }
}
