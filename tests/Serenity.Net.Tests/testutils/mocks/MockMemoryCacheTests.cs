using Microsoft.Extensions.Caching.Memory;

namespace Serenity.Testing;

public class MockMemoryCacheTests
{
    [Fact]
    public void Returns_The_Cached_Value()
    {
        using var cache = new MockMemoryCache();
        cache.Set("key", "value");

        Assert.True(cache.TryGetValue<string>("key", out var value));
        Assert.Equal("value", value);
        Assert.Equal("value", cache.Get<string>("key"));
        Assert.False(cache.TryGetValue("other", out _));
    }

    [Fact]
    public void GetOrCreate_Calls_The_Factory_Once()
    {
        using var cache = new MockMemoryCache();
        var calls = 0;

        for (var i = 0; i < 2; i++)
            Assert.Equal(5, cache.GetOrCreate("key", _ => { calls++; return 5; }));

        Assert.Equal(1, calls);
    }
}
