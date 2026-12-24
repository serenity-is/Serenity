using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.Razor;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using MimeKit;
using Serenity.Extensions;
using Serene.Administration;
using Serene.Membership.Pages;
using System.Globalization;

namespace Serene.Membership;

public sealed class PasswordResetLinkTests : IDisposable
{
    private const string Email = "office@example.test";

    private readonly MemoryDb db = new();
    private readonly Emails emails = new();
    private readonly ModelCapturingViewEngine views = new();
    private readonly PasswordHashService passwordHash = new(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
    private readonly ServiceProvider services;
    private readonly IRowFieldsProvider? oldFieldsProvider;
    private readonly DefaultHttpContext httpContext;
    private readonly AccountPasswordActionsPage page;

    public PasswordResetLinkTests()
    {
        var accessor = new MockHttpContextAccessor();
        services = new ServiceCollection()
            .AddCaching()
            .AddLogging()
            .AddSingleton<IDataProtectionProvider>(new EphemeralDataProtectionProvider())
            .AddSingleton<IConnectionStrings>(db)
            .AddSingleton<ISqlConnections>(db)
            .AddSingleton<IRowFieldsProvider, DefaultRowFieldsProvider>()
            .AddSingleton<IRazorViewEngine>(views)
            .AddSingleton<ITempDataProvider>(new NoTempData())
            .AddSingleton<IModelMetadataProvider>(new EmptyModelMetadataProvider())
            .AddSingleton<IHttpContextAccessor>(accessor)
            .AddSingleton<IPasswordHashService>(passwordHash)
            .BuildServiceProvider();
        // the rows have the dialect of this database
        oldFieldsProvider = RowFieldsProvider.SetLocalFrom(services);
        db.CreateTable<UserRow.RowFields>();
        httpContext = new DefaultHttpContext { RequestServices = services };
        accessor.HttpContext = httpContext;
        page = new()
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext },
            TempData = new TempDataDictionary(httpContext, new NoTempData())
        };
    }

    public void Dispose()
    {
        RowFieldsProvider.SetLocal(oldFieldsProvider);
        services.Dispose();
        db.Dispose();
    }

    private int AddUser(string username, short isActive = 1, string email = Email)
    {
        var (hash, salt) = passwordHash.Hash("Old-Password-1");
        using var connection = db.NewFor<UserRow>();
        return Convert.ToInt32(connection.InsertAndGetID(new UserRow
        {
            Username = username,
            NormalizedUsername = username.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = BaseUserRetrieveService.NormalizeEmail(email),
            DisplayName = username + " name",
            Source = "site",
            PasswordHash = hash,
            PasswordSalt = salt,
            IsActive = isActive,
            InsertDate = DateTime.Now,
            InsertUserId = 1
        }));
    }

    private UserRow GetUser(int userId)
    {
        using var connection = db.NewFor<UserRow>();
        return connection.ById<UserRow>(userId, q => q.SelectTableFields());
    }

    /// <summary>Asks for a link, and returns the model of the email, or null if none was sent.</summary>
    private ResetPasswordEmailModel? Forgot(string email = Email)
    {
        var count = emails.Sent.Count;
        Assert.Null(page.ForgotPassword(new ForgotPasswordRequest { Email = email }, emails, new Site(),
            services.GetRequiredService<ITwoLevelCache>(), NullTextLocalizer.Instance).Data.Error);
        return emails.Sent.Count == count ? null : Assert.IsType<ResetPasswordEmailModel>(views.Models[^1]);
    }

    private static string TokenOf(string? link) => Uri.UnescapeDataString(link!.Split("?t=")[1]);

    private ServiceError? Reset(string token, string password) => page.ResetPassword(new ResetPasswordRequest
    {
        Token = token,
        NewPassword = password,
        ConfirmPassword = password
    }, services.GetRequiredService<ITwoLevelCache>(), db, NullTextLocalizer.Instance, new NullPasswordStrengthValidator(),
        Options.Create(new EnvironmentSettings()), Options.Create(new MembershipSettings())).Data.Error;

    private bool HasPassword(int userId, string password) =>
        GetUser(userId) is var user && passwordHash.Verify(password, user.PasswordHash, user.PasswordSalt) != PasswordVerification.Failed;

    [Fact]
    public void Each_Active_User_Of_A_Shared_Address_Gets_A_Link_In_One_Email()
    {
        AddUser("inactive", isActive: 0);
        var ann = AddUser("ann");
        var bob = AddUser("bob");
        AddUser("carl", email: "carl@example.test");

        var model = Forgot()!;
        Assert.Equal(Email, Assert.Single(emails.Sent).To.Mailboxes.Single().Address);
        Assert.Equal(["ann", "bob"], model.Links.Select(x => x.Username));
        // a view of the application that knows only one link
        Assert.Equal(model.Links[0].ResetLink, model.ResetLink);
        Assert.Equal(Email, model.DisplayName);

        Assert.Null(Reset(TokenOf(model.Links[1].ResetLink), "New-Password-2"));
        Assert.True(HasPassword(bob, "New-Password-2"));
        Assert.True(HasPassword(ann, "Old-Password-1"));

        // a link works once, and the one of the other user still does
        Assert.NotNull(Reset(TokenOf(model.Links[1].ResetLink), "New-Password-3"));
        Assert.Null(Reset(TokenOf(model.Links[0].ResetLink), "New-Password-4"));
        Assert.True(HasPassword(ann, "New-Password-4"));
    }

    /// <summary>
    /// The normalized addresses are equal, but they are different mailboxes.
    /// </summary>
    [Theory]
    [InlineData("boss@contoso-it.test", "boss@contoso-\u0131t.test")] // a dotless i
    [InlineData("boss@contoso-it.test", "boss@contoso-\u0130t.test")] // an I with a dot
    [InlineData("boss@contoso-it.test", "bo\u017Fs@contoso-it.test")] // a long s
    [InlineData("boss@\u03B1\u03C3.test", "boss@\u03B1\u03C2.test")] // a final sigma, which has the same upper case
    [InlineData("mike@contoso-it.test", "mi\u212Ae@contoso-it.test")] // a Kelvin sign, which has the same lower case
    public void An_Address_That_Only_Looks_Alike_Does_Not_Get_The_Link_Of_Another_User(string address, string lookAlike)
    {
        AddUser("ursula", email: lookAlike);
        var boss = AddUser("boss", email: address);
        AddUser("second", email: address.ToUpperInvariant());

        Assert.NotNull(Forgot(address));

        var sent = emails.Sent.Zip(views.Models.Cast<ResetPasswordEmailModel>()).ToArray();
        var (message, model) = Assert.Single(sent, x => x.Second.Links.Any(link => link.Username == "boss"));
        Assert.Equal(address, Assert.Single(message.To.Mailboxes).Address);
        Assert.Equal(["boss", "second"], model.Links.Select(x => x.Username));
        Assert.Equal(model.Links[0].ResetLink, model.ResetLink);
        Assert.Equal(address, model.DisplayName);
        foreach (var other in sent.Where(x => x.Second != model))
        {
            Assert.Equal("ursula", Assert.Single(other.Second.Links).Username);
            Assert.Equal(other.Second.Links[0].ResetLink, other.Second.ResetLink);
            Assert.Equal("ursula name", other.Second.DisplayName);
        }

        Assert.Null(Reset(TokenOf(model.Links[0].ResetLink), "New-Password-2"));
        Assert.True(HasPassword(boss, "New-Password-2"));
    }

    [Fact]
    public void An_Address_That_Can_Not_Be_Reached_Does_Not_Stop_The_Email_Of_Another_User()
    {
        AddUser("ursula", email: "boss@contoso-\u0131t.test");
        AddUser("boss", email: "boss@contoso-it.test");
        emails.FailFor = "\u0131";

        // the error is still told, like the one of a single email
        Assert.NotNull(page.ForgotPassword(new ForgotPasswordRequest { Email = "boss@contoso-it.test" }, emails, new Site(),
            services.GetRequiredService<ITwoLevelCache>(), NullTextLocalizer.Instance).Data.Error);
        Assert.Equal("boss@contoso-it.test", Assert.Single(emails.Sent).To.Mailboxes.Single().Address);
    }

    [Fact]
    public void One_User_Gets_One_Link_Also_Before_The_Account_Is_Activated()
    {
        var userId = AddUser("ann", isActive: 0);
        var model = Forgot()!;
        // the address may not be verified yet
        Assert.Equal(Email, model.DisplayName);
        Assert.Null(Reset(TokenOf(Assert.Single(model.Links).ResetLink), "New-Password-2"));
        Assert.True(HasPassword(userId, "New-Password-2"));
        Assert.Equal((short)0, GetUser(userId).IsActive);

        AddUser("bob", email: "bob@example.test");
        Assert.Equal("bob name", Forgot("bob@example.test")!.DisplayName);

        Assert.Null(Forgot("nobody@example.test"));
    }

    [Fact]
    public void Who_Is_Signed_In_Gets_The_Link_Of_The_Own_Account()
    {
        AddUser("ann");
        var bob = AddUser("bob");
        var user = new UserDefinition { UserId = bob, Username = "bob", Email = Email, DisplayName = "Bob", Source = "site", IsActive = 1 };
        httpContext.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, "bob"),
            new Claim(ClaimTypes.NameIdentifier, bob.ToString(CultureInfo.InvariantCulture))], "Password"));

        var retriever = new MockUserRetrieveService();
        retriever.Add(user);
        var result = Assert.IsType<Result<ServiceResponse>>(page.SendResetPassword(retriever, emails, new Site(),
            services.GetRequiredService<ITwoLevelCache>(), NullTextLocalizer.Instance));
        Assert.Null(result.Data.Error);

        var model = Assert.IsType<ResetPasswordEmailModel>(Assert.Single(views.Models));
        Assert.Equal("bob", Assert.Single(model.Links).Username);
        Assert.Null(Reset(TokenOf(model.ResetLink), "New-Password-2"));
        Assert.True(HasPassword(bob, "New-Password-2"));

        // the next request for the address is again for all
        Assert.Equal(2, Forgot()!.Links.Count);
    }

    [Fact]
    public void The_Date_Of_A_Link_Is_One_That_Every_Database_Stores_As_It_Is()
    {
        var userId = AddUser("ann");
        for (var i = 0; i < 3; i++)
        {
            Assert.NotNull(Forgot());
            Assert.Equal(0, GetUser(userId).UpdateDate!.Value.Ticks % TimeSpan.TicksPerSecond);
        }
    }

    [Fact]
    public void A_Damaged_Link_Is_Refused_Like_An_Old_One()
    {
        var expired = httpContext.RequestServices.GetDataProtector("ResetPassword").ProtectBinary(writer =>
        {
            writer.Write(DateTime.UtcNow.AddHours(-1).ToBinary());
            writer.Write("1");
            writer.Write(0);
        });
        var error = Reset(expired, "New-Password-2")!;
        Assert.Equal(error.Message, Reset("broken", "New-Password-2")!.Message);
        Assert.Equal(error.Code, Reset("broken", "New-Password-2")!.Code);
    }

    private sealed class Emails : IEmailSender
    {
        public List<MimeMessage> Sent { get; } = [];
        public string? FailFor { get; set; }

        public void Send(MimeMessage message, bool skipQueue = false)
        {
            if (FailFor != null && message.To.Mailboxes.Any(x => x.Address.Contains(FailFor, StringComparison.Ordinal)))
                throw new InvalidOperationException("The email server is not available");
            Sent.Add(message);
        }
    }

    private sealed class Site : ISiteAbsoluteUrl
    {
        public string GetExternalUrl() => "https://example.test/app";
        public string GetInternalUrl() => GetExternalUrl();
    }

    private sealed class NoTempData : ITempDataProvider
    {
        public IDictionary<string, object?> LoadTempData(HttpContext context) => new Dictionary<string, object?>();
        public void SaveTempData(HttpContext context, IDictionary<string, object?> values) { }
    }

    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("PasswordResetLinkTests_");
        }
    }
}
