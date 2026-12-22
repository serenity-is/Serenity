using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using Serenity.Extensions;
using System.IO;
using Serene.Administration;
using Serene.AppServices;
using Serene.Membership.Pages;

namespace Serene.Membership;

public sealed class PasswordSignUpActivationTests : IDisposable
{
    private const string Email = "nancy@example.test";
    private const string Password = "Right-Password-1";

    private readonly MemoryDb db = new();
    private readonly SignIns signIns = new();
    private readonly PasswordHashService passwordHash = new(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
    private readonly ServiceProvider services;
    private readonly UserPasswordValidator validator;
    private readonly AccountPage page;
    private readonly int userId;

    public PasswordSignUpActivationTests()
    {
        services = new ServiceCollection()
            .AddCaching()
            .AddLogging()
            .AddSingleton<IDataProtectionProvider>(new EphemeralDataProtectionProvider())
            .AddSingleton<IAuthenticationService>(signIns)
            .AddSingleton<IPasswordHashService>(passwordHash)
            .BuildServiceProvider();
        db.CreateTable<UserRow.RowFields>();
        var (hash, salt) = passwordHash.Hash(Password);
        using (var connection = db.NewFor<UserRow>())
            userId = Convert.ToInt32(connection.InsertAndGetID(new UserRow
            {
                Username = Email,
                NormalizedUsername = Email.ToUpperInvariant(),
                Email = Email,
                DisplayName = "Nancy",
                Source = "sign",
                PasswordHash = hash,
                PasswordSalt = salt,
                IsActive = 0,
                InsertDate = DateTime.Now,
                InsertUserId = 1
            }));

        var cache = services.GetRequiredService<ITwoLevelCache>();
        validator = new(cache, db, new UserRetrieveService(cache, db), passwordHash);
        page = new(cache, NullTextLocalizer.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { RequestServices = services } },
            TempData = new TempDataDictionary(new DefaultHttpContext(), new NoTempData())
        };
    }

    public void Dispose()
    {
        services.Dispose();
        db.Dispose();
    }

    private string Token(int forUserId, int hours = 1)
    {
        using var stream = new MemoryStream();
        using (var writer = new BinaryWriter(stream))
        {
            writer.Write(DateTime.UtcNow.AddHours(hours).ToBinary());
            writer.Write(forUserId);
        }
        return Convert.ToBase64String(services.GetRequiredService<IDataProtectionProvider>().CreateProtector("Activate").Protect(stream.ToArray()));
    }

    private string? SignIn(string password, string? token) =>
        page.Login(new LoginRequest { Username = Email, Password = password, ActivationToken = token }, db, validator, new MockUserClaimCreator()).Data.Error?.Code;

    private short? GetIsActive()
    {
        using var connection = db.NewFor<UserRow>();
        return connection.ById<UserRow>(userId).IsActive;
    }

    [Fact]
    public void The_Link_Activates_Only_With_The_Password_Of_The_Sign_Up_And_Once()
    {
        var token = Token(userId);
        var url = Assert.IsType<RedirectResult>(page.Activate(token, db)).Url;
        Assert.Equal("~/Account/Login?activated=" + Uri.EscapeDataString(Email) + "&activation=" + Uri.EscapeDataString(token), url);
        Assert.Equal((short)0, GetIsActive());

        Assert.Equal("AuthenticationError", SignIn("wrong", token));
        // the password alone doesn't prove the address
        Assert.Equal("InactivatedAccount", SignIn(Password, null));
        Assert.Equal("InvalidActivateToken", SignIn(Password, "broken"));
        Assert.Equal("InvalidActivateToken", SignIn(Password, Token(userId, hours: -1)));
        Assert.Equal("InvalidActivateToken", SignIn(Password, Token(userId + 1)));
        Assert.Equal((short)0, GetIsActive());
        Assert.Equal(0, signIns.Count);

        Assert.Null(SignIn(Password, token));
        Assert.Equal((short)1, GetIsActive());
        Assert.Equal(1, signIns.Count);

        // what the save handler of the user dialog does to deactivate the user
        using (var connection = db.NewFor<UserRow>())
            connection.UpdateById(new UserRow { UserId = userId, IsActive = 0, UpdateDate = DateTime.Now, UpdateUserId = 1 });
        services.GetRequiredService<ITwoLevelCache>().ExpireGroupItems(UserRow.Fields.GenerationKey);
        Assert.IsType<ViewResult>(page.Activate(token, db));
        Assert.Equal("InvalidActivateToken", SignIn(Password, token));
        Assert.Equal((short)0, GetIsActive());
    }

    private sealed class NoTempData : ITempDataProvider
    {
        public IDictionary<string, object?> LoadTempData(HttpContext context) => new Dictionary<string, object?>();
        public void SaveTempData(HttpContext context, IDictionary<string, object?> values) { }
    }

    private sealed class MockUserClaimCreator : IUserClaimCreator
    {
        public ClaimsPrincipal CreatePrincipal(string username, string authType) =>
            new(new GenericIdentity(username, authType));
    }

    private sealed class SignIns : IAuthenticationService
    {
        public int Count { get; private set; }
        public Task<AuthenticateResult> AuthenticateAsync(HttpContext context, string? scheme) => Task.FromResult(AuthenticateResult.NoResult());
        public Task ChallengeAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => Task.CompletedTask;
        public Task ForbidAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => Task.CompletedTask;
        public Task SignInAsync(HttpContext context, string? scheme, ClaimsPrincipal principal, AuthenticationProperties? properties)
        {
            Count++;
            return Task.CompletedTask;
        }
        public Task SignOutAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => Task.CompletedTask;
    }

    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("PasswordSignUpActivationTests_");
        }
    }
}
