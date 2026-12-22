using Microsoft.Extensions.Caching.Memory;
using System.Net;

namespace Serenity.Extensions;

public class PasswordAttemptThrottlerTests
{
    private readonly MemoryCache cache = new(new MemoryCacheOptions());

    private bool Try(string username, string? address, int clientLimit = 3, int userLimit = 5) => Create(username, address, clientLimit, userLimit).Check();

    private PasswordAttemptThrottler Create(string username, string? address, int clientLimit = 3, int userLimit = 5) =>
        new(cache, username, address is null ? null : IPAddress.Parse(address), clientLimit, userLimit);

    private int CountAllowed(string username, string? address, int attempts) =>
        Enumerable.Range(0, attempts).Count(_ => Try(username, address));

    [Fact]
    public void Attempts_From_An_Address_Do_Not_Lock_Out_The_Others()
    {
        // however many of them, as only the ones within the limit of the address are counted for the username
        Assert.Equal(3, CountAllowed("admin", "10.0.0.1", 100));
        Assert.True(Try("admin", "10.0.0.2"));
        Assert.True(Try("nancy", "10.0.0.1"));
    }

    [Fact]
    public void Attempts_From_Many_Addresses_Are_Limited_Together()
    {
        Assert.Equal(5, Enumerable.Range(1, 20).Count(x => Try("admin", "10.0.0." + x)));
        Assert.True(Try("nancy", "10.0.0.1"));
    }

    [Theory]
    [InlineData("admin", "ADMIN", "10.0.0.1", "::ffff:10.0.0.1")]
    [InlineData("admin", "admin", "2001:db8:1:2::1", "2001:db8:1:2:aaaa::9")]
    [InlineData("admin", "admin", null, null)]
    public void Same_Username_And_Client_Are_Counted_Together(string username, string sameUsername, string? address, string? sameAddress)
    {
        Assert.Equal(3, CountAllowed(username, address, 3));
        Assert.False(Try(sameUsername, sameAddress));
    }

    [Fact]
    public void A_Username_With_An_Address_In_It_Is_Not_Counted_For_Another_Username()
    {
        CountAllowed("10.0.0.2|admin", "10.0.0.1", 10);
        CountAllowed("admin|10.0.0.2", "10.0.0.1", 10);
        Assert.Equal(3, CountAllowed("admin", "10.0.0.2", 10));
    }

    [Fact]
    public void A_Right_Password_Clears_Its_Address_And_The_Total_But_Not_The_Other_Addresses()
    {
        CountAllowed("admin", "10.0.0.1", 3);
        var throttler = Create("admin", "10.0.0.2");
        Assert.True(throttler.Check());
        throttler.Reset();

        Assert.False(Try("admin", "10.0.0.1"));
        Assert.Equal(3, CountAllowed("admin", "10.0.0.2", 10));
        Assert.Equal(2, CountAllowed("admin", "10.0.0.3", 10));
    }
}
