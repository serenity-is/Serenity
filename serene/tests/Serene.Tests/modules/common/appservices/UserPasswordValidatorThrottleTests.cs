using Microsoft.AspNetCore.Http;
using Serenity.Extensions;
using System.Net;
using MyRow = Serene.Administration.UserRow;

namespace Serene.AppServices;

public class UserPasswordValidatorThrottleTests
{
    [Fact]
    public void Wrong_Passwords_From_An_Address_Do_Not_Lock_The_User_Out_At_Another()
    {
        using var db = new MemoryDb();
        db.CreateTable<MyRow.RowFields>();
        // few rounds, as it checks many passwords
        var passwordHash = new PasswordHashService(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
        var (hash, salt) = passwordHash.Hash("right");
        using (var connection = db.NewFor<MyRow>())
            connection.Insert(new MyRow
            {
                Username = "nancy",
                NormalizedUsername = "NANCY",
                DisplayName = "Nancy",
                Source = "site",
                PasswordHash = hash,
                PasswordSalt = salt,
                IsActive = 1
            });

        using var services = new ServiceCollection().AddCaching().BuildServiceProvider();
        var cache = services.GetRequiredService<ITwoLevelCache>();
        var request = new DefaultHttpContext();
        var validator = new UserPasswordValidator(cache, db, new UserRetrieveService(cache, db), passwordHash,
            httpContextAccessor: new MockHttpContextAccessor { HttpContext = request });

        PasswordValidationResult validate(string address, string password)
        {
            request.Connection.RemoteIpAddress = IPAddress.Parse(address);
            string? username = "nancy";
            return validator.Validate(ref username, password);
        }

        for (var i = 0; i < 50; i++)
            Assert.Equal(PasswordValidationResult.Invalid, validate("10.0.0.1", "wrong"));
        Assert.Equal(PasswordValidationResult.Throttle, validate("10.0.0.1", "right"));

        Assert.Equal(PasswordValidationResult.Valid, validate("10.0.0.2", "right"));
        // which doesn't give the first one new attempts
        Assert.Equal(PasswordValidationResult.Throttle, validate("10.0.0.1", "wrong"));
    }

    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("UserPasswordValidatorThrottleTests_");
        }
    }
}
