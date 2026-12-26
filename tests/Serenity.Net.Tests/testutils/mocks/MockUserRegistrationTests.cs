namespace Serenity.Testing;

public class MockUserRegistrationTests
{
    private static ClaimsPrincipal GetUser(Action<IServiceCollection> register)
    {
        var services = new ServiceCollection();
        register(services);
        using var provider = services.BuildServiceProvider();
        return provider.GetRequiredService<IUserAccessor>().User;
    }

    [Fact]
    public void UseSysAdmin_Has_The_Same_User_ID_As_The_Request_Context()
    {
        var expected = new NullRequestContext().AsSysAdmin().User.GetIdentifier();

        Assert.False(string.IsNullOrEmpty(expected));
        Assert.Equal(expected, GetUser(services => services.UseSysAdmin()).GetIdentifier());
    }

    [Fact]
    public void AddMockUser_Prefers_The_Passed_User_ID()
    {
        Assert.Equal(MockUserAccessor.MockUserId("joe"),
            GetUser(services => services.AddMockUser(() => "joe")).GetIdentifier());
        Assert.Equal("7", GetUser(services => services.AddMockUser(() => "joe", () => "7")).GetIdentifier());
        Assert.Null(GetUser(services => services.AddMockUser(() => "joe", () => null)).GetIdentifier());
        Assert.Null(GetUser(services => services.AddMockUser(() => null)));
    }
}
