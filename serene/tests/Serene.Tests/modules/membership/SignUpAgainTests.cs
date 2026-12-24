using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.Razor;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using MimeKit;
using Serenity.Extensions;
using Serene.Administration;
using Serene.Membership.Pages;
using System.Security.Claims;

namespace Serene.Membership;

public sealed class SignUpAgainTests : IDisposable
{
    private const string Email = "nancy@example.test";
    private const string FirstPassword = "First-Password-1";

    private readonly MemoryDb db = new();
    private readonly Emails emails = new();
    private readonly ModelCapturingViewEngine views = new();
    private readonly PasswordHashService passwordHash = new(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
    private readonly HookedHashService hashService;
    private readonly ServiceProvider services;
    private readonly IRowFieldsProvider? oldFieldsProvider;
    private readonly AccountPage page;

    public SignUpAgainTests()
    {
        hashService = new(passwordHash);
        var accessor = new MockHttpContextAccessor();
        services = new ServiceCollection()
            .AddCaching()
            .AddLogging()
            .AddSingleton<IDataProtectionProvider>(new EphemeralDataProtectionProvider())
            .AddSingleton<IAuthenticationService>(new NoAuthentication())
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
        db.CreateTable<UserRoleRow.RowFields>();
        db.CreateTable<UserPermissionRow.RowFields>();
        using (var connection = db.NewFor<UserRow>())
            connection.Execute("CREATE UNIQUE INDEX UQ_Users_NormalizedUsername ON Users (NormalizedUsername)");

        var httpContext = new DefaultHttpContext { RequestServices = services };
        accessor.HttpContext = httpContext;
        httpContext.Request.Scheme = "https";
        httpContext.Request.Host = new HostString("example.test");
        page = new(services.GetRequiredService<ITwoLevelCache>(), NullTextLocalizer.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext },
            TempData = new TempDataDictionary(httpContext, new NoTempData()),
            Url = new AppUrls()
        };
    }

    public void Dispose()
    {
        RowFieldsProvider.SetLocal(oldFieldsProvider);
        services.Dispose();
        db.Dispose();
    }

    /// <summary>The tokens of the activation links that were sent.</summary>
    private List<string> Tokens => [.. views.Models.OfType<ActivateEmailModel>().Select(x => Uri.UnescapeDataString(x.ActivateLink!.Split("?t=")[1]))];

    // the action is called by its name, as its parameters depend on the features of the template
    private SignUpResponse Invoke(SignUpRequest request)
    {
        var action = typeof(AccountPage).GetMethods().Single(x => x.Name == nameof(AccountPage.SignUp) &&
            x.GetParameters().Any(p => p.ParameterType == typeof(SignUpRequest)));
        object?[] arguments = [.. Enumerable.Select(action.GetParameters(), object? (x) => x.ParameterType switch
        {
            var type when type == typeof(SignUpRequest) => request,
            var type when type == typeof(IEmailSender) => emails,
            var type when type == typeof(IPasswordHashService) => hashService,
            var type when type == typeof(IPasswordStrengthValidator) => new NullPasswordStrengthValidator(),
            var type when type == typeof(ISiteAbsoluteUrl) => new Site(),
            var type when type.IsAssignableTo(typeof(IUserRetrieveService)) => new DefaultUserProvider(new MockUserAccessor(() => "none"),
                new ClaimCreator(), new MockUserRetrieveService(), services.GetRequiredService<ITwoLevelCache>()),
            _ => null
        })];
        var response = ((Result<SignUpResponse>)action.Invoke(page, arguments)!).Data;
        // not one of the errors that the user should see
        Assert.True(response.Error?.Code != "Exception" || emails.Fail, response.Error?.Details);
        return response;
    }

    private string? SignUp(string password, string email = Email) =>
        Invoke(new SignUpRequest { Email = email, DisplayName = "Nancy " + password, Password = password }).Error?.Code;

    /// <summary>Signs in with a password that is right by a cached user, but maybe no longer in the database.</summary>
    private string? Activate(string password, string token) => page.Login(new LoginRequest { Username = Email, Password = password, ActivationToken = token },
        db, new InactiveUserValidator(), new ClaimCreator()).Data.Error?.Code;

    private UserRow GetUser()
    {
        using var connection = db.NewFor<UserRow>();
        return connection.Single<UserRow>(q => q.SelectTableFields().Where(UserRow.Fields.NormalizedUsername == Email.ToUpperInvariant()));
    }

    private void Execute(Action<IDbConnection> action)
    {
        using var connection = db.NewFor<UserRow>();
        action(connection);
    }

    private bool HasPassword(string password) =>
        GetUser() is var user && passwordHash.Verify(password, user.PasswordHash, user.PasswordSalt) != PasswordVerification.Failed;

    [Fact]
    public void Who_Did_Not_Activate_The_Account_Can_Sign_Up_Again()
    {
        Assert.Null(SignUp(FirstPassword));
        var first = GetUser();
        // the forgot password page before the account is activated
        Execute(x => x.UpdateById(new UserRow { UserId = first.UserId, UpdateDate = DateTime.UtcNow }));

        Assert.Null(SignUp("Second-Password-2", " NANCY@example.test "));
        var second = GetUser();
        Assert.Equal(first.UserId, second.UserId);
        Assert.Equal("NANCY@example.test", second.Email);
        Assert.Equal("Nancy Second-Password-2", second.DisplayName);
        Assert.Equal((short)0, second.IsActive);
        Assert.Null(second.UpdateDate);
        Assert.Null(second.UpdateUserId);
        Assert.False(HasPassword(FirstPassword));
        Assert.True(HasPassword("Second-Password-2"));
        Assert.Equal(2, emails.Sent.Count);

        // the password of the first one doesn't activate it, even when it was checked by a user in the cache
        Assert.Equal("InvalidActivateToken", Activate(FirstPassword, Tokens[0]));
        Assert.Equal("InvalidActivateToken", Activate(FirstPassword, Tokens[1]));
        Assert.Equal((short)0, GetUser().IsActive);
        Activate("Second-Password-2", Tokens[1]);
        Assert.Equal((short)1, GetUser().IsActive);
        Assert.Equal("EmailInUse", SignUp("Third-Password-3"));
        Assert.True(HasPassword("Second-Password-2"));
    }

    [Theory]
    [InlineData("active")]
    [InlineData("deactivated by an administrator")]
    [InlineData("added by an administrator")]
    [InlineData("has a role")]
    [InlineData("has a permission")]
    [InlineData("two users")]
    [InlineData("another username")]
    public void The_Address_Of_Another_User_Can_Not_Be_Taken(string state)
    {
        Assert.Null(SignUp(FirstPassword));
        var id = GetUser().UserId;
        Execute(connection =>
        {
            switch (state)
            {
                case "active":
                    connection.UpdateById(new UserRow { UserId = id, IsActive = 1 });
                    break;
                case "deactivated by an administrator":
                    connection.UpdateById(new UserRow { UserId = id, UpdateUserId = 1 });
                    break;
                case "added by an administrator":
                    connection.UpdateById(new UserRow { UserId = id, Source = "site" });
                    break;
                case "has a role":
                    connection.Insert(new UserRoleRow { UserId = id, RoleId = 1 });
                    break;
                case "has a permission":
                    connection.Insert(new UserPermissionRow { UserId = id, PermissionKey = "Some:Key", Granted = true });
                    break;
                case "two users":
                    var other = GetUser();
                    other.UserId = null;
                    other.Username = "other";
                    other.NormalizedUsername = "OTHER";
                    connection.Insert(other);
                    break;
                default:
                    connection.UpdateById(new UserRow { UserId = id, NormalizedEmail = "OTHER@EXAMPLE.TEST" });
                    break;
            }
        });

        Assert.Equal("EmailInUse", SignUp("Second-Password-2"));
        Assert.True(HasPassword(FirstPassword));
        Assert.Single(emails.Sent);
    }

    [Fact]
    public void An_Address_That_Is_Not_Proved_Gets_No_Text_Of_Who_Signed_Up()
    {
        const string name = "Jane Doe";
        Assert.Null(Invoke(new SignUpRequest { Email = Email, DisplayName = name, Password = FirstPassword }).Error);
        Assert.Equal(name, GetUser().DisplayName);

        Assert.Equal(Email, Assert.Single(views.Models.OfType<ActivateEmailModel>()).DisplayName);
        Assert.Equal(Email, Assert.Single(emails.Sent).To.ToString());
    }

    [Fact]
    public void Signing_Up_Again_Sends_Only_Some_Emails()
    {
        Assert.Equal([null, null, null, null, "TooManyRequests"], Enumerable.Range(0, 5).Select(i => SignUp("Password-" + i)));
        Assert.Equal(4, emails.Sent.Count);
        Assert.True(HasPassword("Password-3"));
        Assert.Null(SignUp(FirstPassword, "other@example.test"));
    }

    [Fact]
    public void An_Email_That_Can_Not_Be_Sent_Does_Not_Block_The_Address()
    {
        emails.Fail = true;
        Assert.NotNull(SignUp(FirstPassword));
        emails.Fail = false;
        Assert.Null(SignUp("Second-Password-2"));
        Assert.True(HasPassword("Second-Password-2"));
    }

    [Fact]
    public void Who_Is_Second_At_The_Same_Moment_Gets_The_Same_Error()
    {
        // the other one is saved after the address was checked, while the password is hashed
        hashService.BeforeHash = () =>
        {
            hashService.BeforeHash = null;
            Assert.Null(SignUp(FirstPassword));
        };
        Assert.Equal("EmailInUse", SignUp("Second-Password-2"));
        Assert.True(HasPassword(FirstPassword));
        Assert.Single(emails.Sent);

        // both sign up again
        hashService.BeforeHash = () =>
        {
            hashService.BeforeHash = null;
            Assert.Null(SignUp("Third-Password-3"));
        };
        Assert.Equal("EmailInUse", SignUp("Fourth-Password-4"));
        Assert.True(HasPassword("Third-Password-3"));

        // it is activated while someone signs up again
        hashService.BeforeHash = () => Activate("Third-Password-3", Tokens[^1]);
        Assert.Equal("EmailInUse", SignUp("Fifth-Password-5"));
        Assert.Equal((short)1, GetUser().IsActive);
        Assert.True(HasPassword("Third-Password-3"));
    }

    [Theory]
    [InlineData("nancy")]
    [InlineData("nancy@example.test, bob@example.test")]
    [InlineData("nancy @example.test")]
    [InlineData("Nancy <nancy@example.test>")]
    public void A_Text_That_Is_Not_An_Email_Address_Is_Refused(string email)
    {
        Assert.Equal("InvalidEmail", SignUp(FirstPassword, email));
        Assert.Empty(emails.Sent);
    }

    private sealed class Emails : IEmailSender
    {
        public bool Fail { get; set; }
        public List<MimeMessage> Sent { get; } = [];
        public void Send(MimeMessage message, bool skipQueue = false)
        {
            if (Fail)
                throw new InvalidOperationException("No email server");
            Sent.Add(message);
        }
    }

    private sealed class HookedHashService(IPasswordHashService inner) : IPasswordHashService
    {
        public Action? BeforeHash { get; set; }

        public PasswordHashResult Hash(string password)
        {
            BeforeHash?.Invoke();
            return inner.Hash(password);
        }

        public PasswordVerification Verify(string? password, string? hash, string? salt) => inner.Verify(password, hash, salt);
    }

    private sealed class Site : ISiteAbsoluteUrl
    {
        public string GetExternalUrl() => "https://example.test/app";
        public string GetInternalUrl() => GetExternalUrl();
    }

    private sealed class AppUrls : IUrlHelper
    {
        public ActionContext ActionContext { get; } = new();
        public string? Action(UrlActionContext context) => null;
        public string? Content(string? contentPath) => contentPath?.TrimStart('~');
        public bool IsLocalUrl(string? url) => true;
        public string? Link(string? routeName, object? values) => null;
        public string? RouteUrl(UrlRouteContext context) => null;
    }

    private sealed class InactiveUserValidator : IUserPasswordValidator
    {
        public PasswordValidationResult Validate(ref string username, string password) => PasswordValidationResult.InactiveUser;
    }

    private sealed class ClaimCreator : IUserClaimCreator
    {
        public ClaimsPrincipal CreatePrincipal(string username, string authType) =>
            new(new ClaimsIdentity([new Claim(ClaimTypes.Name, username)], authType));
    }

    private sealed class NoAuthentication : IAuthenticationService
    {
        public Task<AuthenticateResult> AuthenticateAsync(HttpContext context, string? scheme) => Task.FromResult(AuthenticateResult.NoResult());
        public Task ChallengeAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => Task.CompletedTask;
        public Task ForbidAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => Task.CompletedTask;
        public Task SignInAsync(HttpContext context, string? scheme, ClaimsPrincipal principal, AuthenticationProperties? properties) => Task.CompletedTask;
        public Task SignOutAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => Task.CompletedTask;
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
            byKey["Default"] = new MemoryDbInstance("SignUpAgainTests_");
        }
    }
}
