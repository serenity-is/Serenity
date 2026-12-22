namespace Serene.AppServices;

public class DirectoryPasswordChangePolicyTests
{
    private sealed class Directory : IDirectoryService
    {
        public DirectoryEntry Validate(string? username, string password) => throw new NotImplementedException();
    }

    [Theory]
    [InlineData("ldap", true, true)]
    [InlineData("ldap", false, false)] // the directory is not used anymore, so the copy is the password
    [InlineData("site", true, false)]
    [InlineData("sign", true, false)]
    [InlineData(null, true, false)]
    public void Refuses_The_Users_Of_The_Directory_While_There_Is_One(string? source, bool hasDirectory, bool refused)
    {
        var policy = new DirectoryPasswordChangePolicy(NullTextLocalizer.Instance, hasDirectory ? new Directory() : null);
        Assert.Equal(refused ? Serenity.Extensions.ChangePasswordValidationTexts.PasswordManagedByDirectory.ToString(NullTextLocalizer.Instance) : null,
            policy.GetDenial(new UserDefinition { UserId = 5, IsActive = 1, Username = "nancy", Source = source! }));
    }
}
