namespace Serenity.Testing;

public class MockAntiforgeryTests
{
    [Fact]
    public void Counts_The_Calls_Of_Each_Method_Separately()
    {
        var antiforgery = new MockAntiforgery();
        antiforgery.GetAndStoreTokens(null);
        antiforgery.GetAndStoreTokens(null);
        antiforgery.GetTokens(null);

        Assert.Equal(2, antiforgery.GetAndStoreTokensCalls);
        Assert.Equal(1, antiforgery.GetTokensCalls);
    }
}
