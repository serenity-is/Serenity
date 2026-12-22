using Serenity.Extensions.DependencyInjection;
using Serenity.Web.Providers;

namespace Serenity.Extensions;

public class PasswordHashServiceTests
{
    // the ones that the first migration gives to the admin user, for "serenity"
    private const string LegacyHash = "rfqpSPYs0ekFlPyvIRTXsdhE/qrTHFF+kKsAUla7pFkXL4BgLGlTe89GDX5DBysenMDj8AqbIZPybqvusyCjwQ";
    private const string LegacySalt = "hJf_F";

    private static PasswordHashService Create(int rounds = 1000) =>
        new(Options.Create(new MembershipSettings { PasswordHashIterations = rounds }));

    [Fact]
    public void A_New_Hash_Fits_Into_The_Columns_And_Is_Another_One_Each_Time()
    {
        var service = Create(new MembershipSettings().PasswordHashIterations);
        var (hash, salt) = service.Hash("secret");

        Assert.Equal(84, hash.Length);
        Assert.True(hash.Length <= Serene.Administration.UserRow.Fields.PasswordHash.Size);
        Assert.InRange(salt.Length, 1, Serene.Administration.UserRow.Fields.PasswordSalt.Size);
        Assert.NotEqual(hash, service.Hash("secret").Hash);

        Assert.Equal(PasswordVerification.Success, service.Verify("secret", hash, salt));
        Assert.Equal(PasswordVerification.Failed, service.Verify("Secret", hash, salt));
    }

    [Fact]
    public void A_Hash_Of_An_Earlier_Version_Works_And_Should_Be_Renewed()
    {
        var service = Create();
        Assert.Equal(PasswordVerification.SuccessRehashNeeded, service.Verify("serenity", LegacyHash, LegacySalt));
        // they were compared like this
        Assert.Equal(PasswordVerification.SuccessRehashNeeded, service.Verify("serenity", LegacyHash.ToUpperInvariant(), LegacySalt));
        Assert.Equal(PasswordVerification.Failed, service.Verify("another", LegacyHash, LegacySalt));
        Assert.Equal(PasswordVerification.Failed, service.Verify("serenity", LegacyHash, "other"));
    }

    [Fact]
    public void A_Hash_With_Fewer_Rounds_Should_Be_Renewed_But_Not_One_With_More()
    {
        var (hash, salt) = Create(1000).Hash("secret");
        Assert.Equal(PasswordVerification.SuccessRehashNeeded, Create(2000).Verify("secret", hash, salt));
        Assert.Equal(PasswordVerification.Success, Create(500).Verify("secret", hash, salt));
        Assert.Equal(PasswordVerification.Failed, Create(2000).Verify("another", hash, salt));
    }

    [Fact]
    public void A_New_Hash_Of_An_Earlier_Hash_Works_And_Should_Be_Renewed()
    {
        var service = Create();
        var hash = service.Hash(SiteMembershipProvider.ComputeSHA512("secret" + "abcde")).Hash;
        Assert.Equal(PasswordVerification.SuccessRehashNeeded, service.Verify("secret", hash, "abcde"));
        Assert.Equal(PasswordVerification.Failed, service.Verify("another", hash, "abcde"));
        // the earlier hash is not a password
        Assert.Equal(PasswordVerification.Failed, service.Verify(SiteMembershipProvider.ComputeSHA512("secret" + "abcde"), hash, "abcde"));
    }

    [Fact]
    public void Values_That_Are_Not_A_Hash_Are_Wrong_Passwords()
    {
        var service = Create();
        var (hash, salt) = service.Hash("secret");
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", null, null));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", "", ""));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", "x", "x"));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", hash, null));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", hash, "unassigned"));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", LegacyHash, "unassigned"));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", hash[..^1] + "?", salt));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", hash[..^4], salt));
        Assert.Equal(PasswordVerification.Failed, service.Verify("secret", "AQ" + new string('!', 82), salt));
        Assert.Equal(PasswordVerification.Failed, service.Verify("", hash, salt));
        Assert.Equal(PasswordVerification.Failed, service.Verify(null, hash, salt));
        Assert.Throws<ArgumentException>(() => service.Hash(""));
    }

    [Fact]
    public void Registration_Uses_The_Settings_And_Keeps_The_One_Of_The_Application()
    {
        using (var services = new ServiceCollection().AddPasswordHashing()
            .Configure<MembershipSettings>(x => x.PasswordHashIterations = 2000).BuildServiceProvider())
        {
            var service = services.GetRequiredService<IPasswordHashService>();
            var (hash, salt) = Create(1000).Hash("secret");
            Assert.Equal(PasswordVerification.SuccessRehashNeeded, service.Verify("secret", hash, salt));
            Assert.Equal(PasswordVerification.Success, Create(2000).Verify("secret", service.Hash("secret").Hash, PasswordHashService.SaltInHash));
        }

        var own = Create();
        using (var services = new ServiceCollection().AddSingleton<IPasswordHashService>(own).AddPasswordHashing().BuildServiceProvider())
            Assert.Same(own, services.GetRequiredService<IPasswordHashService>());
    }
}
