using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.Razor;
using Microsoft.AspNetCore.Mvc.Rendering;
using Microsoft.AspNetCore.Mvc.ViewEngines;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using MimeKit;

namespace Serenity.Extensions;

public class AccountPasswordActionsPageBaseTests
{
    private class CaptureEmailSender : IEmailSender
    {
        public MimeMessage? Message { get; private set; }

        public bool Fail { get; set; }

        public void Send(MimeMessage message, bool skipQueue = false)
        {
            if (Fail)
                throw new InvalidOperationException("The email server is not available");
            Message = message;
        }
    }

    private class StubSiteAbsoluteUrl : ISiteAbsoluteUrl
    {
        public string ExternalUrl { get; set; } = "https://example.com";
        public string GetExternalUrl() => ExternalUrl;
        public string GetInternalUrl() => ExternalUrl;
    }

    private class StubPasswordValidator : IUserPasswordValidator
    {
        public PasswordValidationResult Result { get; set; } = PasswordValidationResult.Valid;
        public int Calls { get; private set; }

        public PasswordValidationResult Validate(ref string username, string password)
        {
            Calls++;
            return Result;
        }
    }

    private class StubElevationHandler : IElevationHandler
    {
        public bool IsElevated { get; set; }

        public void AppendElevationTokenToCookies() => throw new NotImplementedException();
        public void DeleteToken() => throw new NotImplementedException();

        public void ValidateElevationToken()
        {
            if (!IsElevated)
                throw new ValidationError("RequiresElevation", "Token not found");
        }
    }

    private class PasswordUserDefinition : MockUserDefinition, IHasPassword
    {
        public bool HasPassword { get; set; }
    }

    private class TestPage : AccountPasswordActionsPageBase<MockUserRow>
    {
        public string ModuleFolderExposed => ModuleFolder;
        public string ModulePathExposed(string key) => ModulePath(key);
        public ModulePageModel GetForgotPasswordPageModelExposed() => GetForgotPasswordPageModel();
        public ModulePageModel GetResetPasswordPageModelExposed(string token, MembershipSettings settings) =>
            GetResetPasswordPageModel(token, settings);
        public string GenerateResetPasswordTokenExposed(MockUserRow user) => GenerateResetPasswordToken(user);
    }

    private class NormalizedEmailTestPage : AccountPasswordActionsPageBase<MockNormalizedEmailUserRow>
    {
    }

    private class PasswordChangeRequiredTestPage : AccountPasswordActionsPageBase<MockPasswordChangeRequiredUserRow>
    {
        public string GenerateResetPasswordTokenExposed(MockPasswordChangeRequiredUserRow user) => GenerateResetPasswordToken(user);
    }

    private class FakeView : IView
    {
        public string Path => "/Test/View.cshtml";
        public bool Exists => true;

        public Task RenderAsync(ViewContext context)
        {
            context.Writer.Write("RENDERED");
            return Task.CompletedTask;
        }
    }

    private class FakeViewEngine : IRazorViewEngine
    {
        public ViewEngineResult GetView(string? executingFilePath, string viewPath, bool isMainPage) =>
            ViewEngineResult.Found(viewPath, new FakeView());

        public ViewEngineResult FindView(ActionContext actionContext, string viewName, bool isMainPage) =>
            GetView(null, viewName, isMainPage);

        public RazorPageResult FindPage(ActionContext actionContext, string pageName) => new(pageName, []);

        public RazorPageResult GetPage(string? executingFilePath, string pagePath) => new(pagePath, []);

        public string GetAbsolutePath(string? executingFilePath, string pagePath) => pagePath;
    }

    private class FakeTempDataProvider : ITempDataProvider
    {
        public IDictionary<string, object?> LoadTempData(HttpContext context) => new Dictionary<string, object?>();
        public void SaveTempData(HttpContext context, IDictionary<string, object?> values)
        {
        }
    }

    private sealed class DirectoryPolicy : IPasswordChangePolicy
    {
        public const string Email = "user@directory.test";
        public const string Message = "managed by the directory";
        public string? GetDenial(IUserDefinition user) => user.Email == Email ? Message : null;
    }

    private sealed class CapturePublisher : IAccountEventPublisher
    {
        public List<AccountEvent> Published { get; } = [];

        public void Publish(AccountEvent accountEvent, IUnitOfWork? unitOfWork = null) =>
            unitOfWork!.OnCommit += () => Published.Add(accountEvent);
    }

    private sealed class Ctx
    {
        public CapturePublisher Events = new();
        public TestPage Page = null!;
        public MockDbConnection Connection = new();
        public IDataProtectionProvider Provider = new EphemeralDataProtectionProvider();
        public CaptureEmailSender EmailSender = new();
        public StubSiteAbsoluteUrl SiteUrl = new();
        public StubPasswordValidator PasswordValidator = new();
        public TestTwoLevelCache Cache = new();
        public MockUserRetrieveService UserRetrieve = new();
        public DefaultHttpContext HttpContext = new();
        public StubElevationHandler Elevation = new();
    }

    private static Ctx CreateContext(IUserDefinition? userDefinition = null, MockUserRow? connectionUser = null,
        bool loggedIn = true, bool withElevation = true, IPasswordHashService? passwordHash = null)
    {
        var ctx = new Ctx();
        ctx.Connection.InterceptManipulateRow(_ => 1);
        ctx.Connection.InterceptFindRow(_ => new OptionalValue<IRow>(connectionUser!));
        ctx.Connection.InterceptListRows(_ => new OptionalValue<System.Collections.IList>(
            connectionUser is null ? new List<MockUserRow>() : new List<MockUserRow> { connectionUser }));

        if (userDefinition != null)
            ctx.UserRetrieve.Add(userDefinition);

        if (loggedIn)
        {
            var identity = new GenericIdentity("user", "Test");
            identity.AddClaim(new Claim(ClaimTypes.NameIdentifier, "1"));
            ctx.HttpContext.User = new ClaimsPrincipal(identity);
        }
        else
        {
            ctx.HttpContext.User = new ClaimsPrincipal(new GenericIdentity("", "Test"));
        }

        var services = new ServiceCollection();
        services.AddSingleton(ctx.Provider);
        services.AddSingleton<ISqlConnections>(new MockSqlConnections { OnNewByKey = _ => ctx.Connection });
        services.AddSingleton<IRazorViewEngine>(new FakeViewEngine());
        services.AddSingleton<ITempDataProvider>(new FakeTempDataProvider());
        services.AddSingleton<IModelMetadataProvider>(new EmptyModelMetadataProvider());
        services.AddSingleton<IHttpContextAccessor>(new MockHttpContextAccessor { HttpContext = ctx.HttpContext });
        if (withElevation)
            services.AddSingleton<IElevationHandler>(ctx.Elevation);
        if (passwordHash != null)
            services.AddSingleton(passwordHash);
        services.AddSingleton<IUserRetrieveService>(ctx.UserRetrieve);
        services.AddSingleton<IPasswordChangePolicy, DirectoryPolicy>();
        services.AddSingleton<IAccountEventPublisher>(ctx.Events);
        ctx.HttpContext.RequestServices = services.BuildServiceProvider();

        ctx.Page = new TestPage
        {
            ControllerContext = new ControllerContext { HttpContext = ctx.HttpContext },
            TempData = new TempDataDictionary(ctx.HttpContext, new FakeTempDataProvider())
        };
        return ctx;
    }

    private static MockUserRow CreateUser(int id = 1)
    {
        return new MockUserRow
        {
            UserId = id,
            Name = "Name",
            DisplayName = "Display",
            Email = "user@example.com",
            PasswordHash = "hash",
            PasswordSalt = "salt",
            UpdateDate = new DateTime(2024, 1, 1, 0, 0, 0, DateTimeKind.Utc)
        };
    }

    [Fact]
    public void ModuleFolder_And_ModulePath_Are_Expected()
    {
        var ctx = CreateContext();
        Assert.Equal("~/Serenity.Extensions/esm/Modules/Membership/PasswordActions/", ctx.Page.ModuleFolderExposed);
        Assert.Equal("~/Serenity.Extensions/esm/Modules/Membership/PasswordActions/XPage.js", ctx.Page.ModulePathExposed("X"));
    }

    [Fact]
    public void GetForgotPasswordPageModel_Returns_Expected_Model()
    {
        var model = CreateContext().Page.GetForgotPasswordPageModelExposed();
        Assert.Contains("ForgotPasswordPage.js", model.Module);
        Assert.Equal("_LayoutNoNavigation", model.Layout);
    }

    [Fact]
    public void GetResetPasswordPageModel_Returns_Options()
    {
        var model = CreateContext().Page.GetResetPasswordPageModelExposed("tok",
            new MembershipSettings { MinPasswordLength = 7 });

        Assert.Contains("ResetPasswordPage.js", model.Module);
        Assert.Equal("_LayoutNoNavigation", model.Layout);
        var options = Assert.IsType<ResetPasswordOptions>(model.Options);
        Assert.Equal("tok", options.token);
        Assert.Equal(7, options.minPasswordLength);
    }

    [Fact]
    public void ChangePassword_Get_Returns_ChangePassword_Page()
    {
        var ctx = CreateContext(new MockUserDefinition("1", "user"));
        var result = ctx.Page.ChangePassword(ctx.UserRetrieve);
        var pageResult = Assert.IsType<ModulePageResult>(result);
        Assert.Contains("ChangePasswordPage.js", pageResult.Model.Module);
    }

    [Fact]
    public void ChangePassword_Get_Redirects_To_SetPassword_When_No_Password()
    {
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", HasPassword = false });
        var result = ctx.Page.ChangePassword(ctx.UserRetrieve);
        var pageResult = Assert.IsType<ModulePageResult>(result);
        Assert.Contains("SetPasswordPage.js", pageResult.Model.Module);
    }

    [Fact]
    public void SetPassword_Returns_SetPassword_Page()
    {
        var result = CreateContext().Page.SetPassword();
        var pageResult = Assert.IsType<ModulePageResult>(result);
        Assert.Contains("SetPasswordPage.js", pageResult.Model.Module);
    }

    [Fact]
    public void ForgotPassword_Get_Returns_Page()
    {
        var result = CreateContext().Page.ForgotPassword();
        var pageResult = Assert.IsType<ModulePageResult>(result);
        Assert.Contains("ForgotPasswordPage.js", pageResult.Model.Module);
    }

    [Fact]
    public void SendResetPassword_Calls_ForgotPassword()
    {
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", Email = "a@b.c" },
            CreateUser());
        var result = Assert.IsType<Result<ServiceResponse>>(ctx.Page.SendResetPassword(
            ctx.UserRetrieve, ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance));

        Assert.NotNull(result.Data);
        Assert.Null(result.Data.Error);
        Assert.NotNull(ctx.EmailSender.Message);
    }

    [Fact]
    public void A_User_That_A_Policy_Refuses_Is_Told_Why_By_Each_Password_Page()
    {
        var user = CreateUser();
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", Email = DirectoryPolicy.Email, HasPassword = true }, user);
        var connections = new MockSqlConnections { OnNewByKey = _ => ctx.Connection };
        var saved = 0;
        ctx.Connection.InterceptManipulateRow(_ => { saved++; return 1; });
        var token = ctx.Page.GenerateResetPasswordTokenExposed(user);

        static void IsError(IActionResult result) =>
            Assert.Equal(DirectoryPolicy.Message, Assert.IsType<ValidationError>(Assert.IsType<ViewResult>(result).Model).Message);
        static void IsRefused(ServiceError? error)
        {
            Assert.Equal(PasswordChangePolicyExtensions.PasswordChangeDeniedCode, error?.Code);
            Assert.Equal(DirectoryPolicy.Message, error?.Message);
        }

        IsError(ctx.Page.ChangePassword(ctx.UserRetrieve));
        IsError(ctx.Page.SetPassword());
        IsError(ctx.Page.ResetPassword(token, connections, NullTextLocalizer.Instance, Options.Create(new MembershipSettings())));

        IsRefused(Assert.IsType<Result<SendResetPasswordResponse>>(ctx.Page.SendResetPassword(ctx.UserRetrieve, ctx.EmailSender,
            ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance)).Data.Error);
        IsRefused(ctx.Page.ChangePassword(new ChangePasswordRequest
        {
            OldPassword = "old",
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, ctx.PasswordValidator, new NullPasswordStrengthValidator(), ctx.UserRetrieve,
            Options.Create(new MembershipSettings()), Options.Create(new EnvironmentSettings()), NullTextLocalizer.Instance).Data.Error);
        IsRefused(ctx.Page.ResetPassword(new ResetPasswordRequest
        {
            Token = token,
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, connections, NullTextLocalizer.Instance, new NullPasswordStrengthValidator(),
            Options.Create(new EnvironmentSettings()), Options.Create(new MembershipSettings())).Data.Error);

        Assert.Equal(0, ctx.PasswordValidator.Calls);
        Assert.Null(ctx.EmailSender.Message);
        Assert.Equal(0, saved);
    }

    [Fact]
    public void ForgotPassword_Does_Not_Tell_Which_Users_A_Policy_Refuses()
    {
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", Email = DirectoryPolicy.Email },
            CreateUser(), loggedIn: false);
        var result = ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "user@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance);
        Assert.Null(result.Data.Error);
    }

    [Fact]
    public void SendResetPassword_Returns_Error_When_User_Not_Found()
    {
        var ctx = CreateContext();
        Assert.Throws<ValidationError>(() => ctx.Page.SendResetPassword(
            ctx.UserRetrieve, ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance));
    }

    [Fact]
    public void ForgotPassword_Sends_Email_For_Existing_User()
    {
        var ctx = CreateContext(connectionUser: CreateUser());
        var result = ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "user@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance);

        Assert.Null(result.Data.Error);
        var message = ctx.EmailSender.Message.AssertNotNull();
        Assert.Equal("user@example.com", Assert.Single(message.To.Mailboxes).Address);
    }

    [Fact]
    public void ForgotPassword_Tells_The_Request_Also_When_The_Email_Can_Not_Be_Sent()
    {
        var ctx = CreateContext(connectionUser: CreateUser());
        ctx.EmailSender.Fail = true;
        Assert.NotNull(ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "user@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance).Data.Error);
        var accountEvent = Assert.Single(ctx.Events.Published);
        Assert.Equal((AccountEventKind.PasswordResetRequested, "1"), (accountEvent.Kind, accountEvent.UserId));
    }

    [Fact]
    public void ForgotPassword_Skips_A_User_Whose_Address_Is_Only_Similar()
    {
        // what a database that ignores the accents finds
        var user = CreateUser();
        user.Email = "us\u00E9r@example.com";
        var ctx = CreateContext(connectionUser: user);
        Assert.Null(ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "user@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance).Data.Error);
        Assert.Null(ctx.EmailSender.Message);

        // the case doesn't matter
        user.Email = "User@Example.com";
        Assert.Null(ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "user@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance).Data.Error);
        Assert.NotNull(ctx.EmailSender.Message);
    }

    [Fact]
    public void ForgotPassword_Sends_Only_Some_Emails_To_A_User_And_Keeps_The_Last_Link_Working()
    {
        var user = CreateUser();
        var ctx = CreateContext(connectionUser: user);

        // whether an email is sent, where the response is the same
        bool Request()
        {
            ctx.EmailSender = new();
            var updates = ctx.Connection.ManipulateRowCalls.Count;
            var response = ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "user@example.com" },
                ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance).Data;
            Assert.Null(response.Error);
            // the update date, which the links have, is only changed with an email
            Assert.Equal(ctx.EmailSender.Message != null, ctx.Connection.ManipulateRowCalls.Count > updates);
            return ctx.EmailSender.Message != null;
        }

        Assert.Equal([true, true, true, false, false], Enumerable.Range(0, 5).Select(_ => Request()));

        // each user has a limit
        user.UserId = 2;
        Assert.True(Request());
    }

    [Fact]
    public void ForgotPassword_Compares_Email_When_Row_Has_No_Normalized_Field()
    {
        var ctx = CreateContext();
        ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "User@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance);

        var query = Assert.Single(ctx.Connection.ListRowsCalls).Query;
        Assert.Contains("User@example.com", query.Params!.Values.Select(x => x as string));
    }

    [Fact]
    public void ForgotPassword_Uses_Normalized_Field_When_Row_Implements_Interface()
    {
        var ctx = CreateContext();
        var page = new NormalizedEmailTestPage
        {
            ControllerContext = ctx.Page.ControllerContext,
            TempData = ctx.Page.TempData
        };

        page.ForgotPassword(new ForgotPasswordRequest { Email = "User@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance);

        var query = Assert.Single(ctx.Connection.ListRowsCalls).Query;
        Assert.Contains("NormalizedEmail", query.ToString());
        Assert.Contains("USER@EXAMPLE.COM", query.Params!.Values.Select(x => x as string));
    }

    [Fact]
    public void ForgotPassword_Returns_Success_When_User_Not_Found()
    {
        var ctx = CreateContext();
        var result = ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "none@example.com" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance);

        Assert.Null(result.Data.Error);
        Assert.Null(ctx.EmailSender.Message);
    }

    [Fact]
    public void ForgotPassword_Returns_Error_For_Null_Or_Empty_Request()
    {
        var ctx = CreateContext();
        var nullResult = ctx.Page.ForgotPassword(null!, ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance);
        Assert.NotNull(nullResult.Data.Error);

        var emptyResult = ctx.Page.ForgotPassword(new ForgotPasswordRequest { Email = "" },
            ctx.EmailSender, ctx.SiteUrl, ctx.Cache, NullTextLocalizer.Instance);
        Assert.NotNull(emptyResult.Data.Error);
    }

    [Fact]
    public void ChangePassword_Post_Updates_Password_When_Valid()
    {
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", HasPassword = true });
        var result = ctx.Page.ChangePassword(new ChangePasswordRequest
        {
            OldPassword = "old",
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, ctx.PasswordValidator, new NullPasswordStrengthValidator(), ctx.UserRetrieve,
            Options.Create(new MembershipSettings()), Options.Create(new EnvironmentSettings()),
            NullTextLocalizer.Instance);

        Assert.Null(result.Data.Error);
        Assert.Equal(1, ctx.PasswordValidator.Calls);
    }

    [Fact]
    public void ChangePassword_Post_Returns_Error_When_OldPassword_Invalid()
    {
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", HasPassword = true });
        ctx.PasswordValidator.Result = PasswordValidationResult.Invalid;

        var result = ctx.Page.ChangePassword(new ChangePasswordRequest
        {
            OldPassword = "old",
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, ctx.PasswordValidator, new NullPasswordStrengthValidator(), ctx.UserRetrieve,
            Options.Create(new MembershipSettings()), Options.Create(new EnvironmentSettings()),
            NullTextLocalizer.Instance);

        Assert.NotNull(result.Data.Error);
    }

    [Fact]
    public void ChangePassword_Post_Returns_Error_When_Confirmation_Mismatch()
    {
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", HasPassword = true });
        var result = ctx.Page.ChangePassword(new ChangePasswordRequest
        {
            OldPassword = "old",
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Other1234!"
        }, ctx.Cache, ctx.PasswordValidator, new NullPasswordStrengthValidator(), ctx.UserRetrieve,
            Options.Create(new MembershipSettings()), Options.Create(new EnvironmentSettings()),
            NullTextLocalizer.Instance);

        Assert.NotNull(result.Data.Error);
    }

    [Fact]
    public void ChangePassword_Post_Refuses_The_Password_That_The_User_Has()
    {
        var ctx = CreateContext(new PasswordUserDefinition { Id = "1", Username = "user", HasPassword = true });
        ServiceError? Change(string oldPassword, string newPassword) => ctx.Page.ChangePassword(new ChangePasswordRequest
        {
            OldPassword = oldPassword,
            NewPassword = newPassword,
            ConfirmPassword = newPassword
        }, ctx.Cache, ctx.PasswordValidator, new NullPasswordStrengthValidator(), ctx.UserRetrieve,
            Options.Create(new MembershipSettings()), Options.Create(new EnvironmentSettings()),
            NullTextLocalizer.Instance).Data.Error;

        var error = Change("Given#1234", "Given#1234");
        Assert.Equal(("PasswordSameAsOld", "NewPassword"), (error?.Code, error?.Arguments));
        Assert.Empty(ctx.Connection.ManipulateRowCalls);

        // who doesn't know the password isn't told that it is another one
        ctx.PasswordValidator.Result = PasswordValidationResult.Invalid;
        Assert.Equal("CurrentPasswordMismatch", Change("Given#1234", "Given#1234")?.Code);

        ctx.PasswordValidator.Result = PasswordValidationResult.Valid;
        Assert.Null(Change("Given#1234", "given#1234"));
        Assert.Single(ctx.Connection.ManipulateRowCalls);
    }

    [Theory]
    [InlineData(true, true, "Given#1234", "PasswordSameAsOld")]
    [InlineData(true, true, "Other#1234", null)]
    // a user who forgot the password may choose it again
    [InlineData(false, true, "Given#1234", null)]
    // the hashes of the application may be of another kind
    [InlineData(true, false, "Given#1234", null)]
    public void ResetPassword_Post_Refuses_The_Password_That_The_User_Must_Change(bool required, bool registered,
        string newPassword, string? errorCode)
    {
        var service = new PasswordHashService(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
        var (hash, salt) = service.Hash("Given#1234");
        var user = new MockPasswordChangeRequiredUserRow
        {
            UserId = 1,
            Name = "user",
            PasswordHash = hash,
            PasswordSalt = salt,
            PasswordChangeRequired = required
        };
        var ctx = CreateContext(loggedIn: false, passwordHash: registered ? service : null);
        ctx.Connection.InterceptFindRow(_ => new OptionalValue<IRow>(user));
        var page = new PasswordChangeRequiredTestPage
        {
            ControllerContext = ctx.Page.ControllerContext,
            TempData = ctx.Page.TempData
        };

        var error = page.ResetPassword(new ResetPasswordRequest
        {
            Token = page.GenerateResetPasswordTokenExposed(user),
            NewPassword = newPassword,
            ConfirmPassword = newPassword
        }, ctx.Cache, new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()),
            Options.Create(new MembershipSettings())).Data.Error;

        Assert.Equal(errorCode, error?.Code);
        if (errorCode != null)
            Assert.Empty(ctx.Connection.ManipulateRowCalls);
        else
            Assert.False(Assert.IsType<MockPasswordChangeRequiredUserRow>(
                Assert.Single(ctx.Connection.ManipulateRowCalls).Row).PasswordChangeRequired);
    }

    [Fact]
    public void ChangePassword_Post_Needs_An_Elevation_For_Users_Without_Password()
    {
        static ServiceError? SetPassword(Ctx ctx, string confirm = "Abcd1234!") =>
            ctx.Page.ChangePassword(new ChangePasswordRequest
            {
                NewPassword = "Abcd1234!",
                ConfirmPassword = confirm
            }, ctx.Cache, ctx.PasswordValidator, new NullPasswordStrengthValidator(), ctx.UserRetrieve,
                Options.Create(new MembershipSettings()), Options.Create(new EnvironmentSettings()),
                NullTextLocalizer.Instance).Data.Error;

        var user = new PasswordUserDefinition { Id = "1", Username = "user", HasPassword = false };
        var ctx = CreateContext(user);
        Assert.Equal("RequiresElevation", SetPassword(ctx)?.Code);
        Assert.Empty(ctx.Connection.ManipulateRowCalls);

        ctx.Elevation.IsElevated = true;
        Assert.Equal("PasswordConfirmMismatch", SetPassword(ctx, "Other1234!")?.Code);
        Assert.Empty(ctx.Connection.ManipulateRowCalls);

        Assert.Null(SetPassword(ctx));
        Assert.Single(ctx.Connection.ManipulateRowCalls);
        Assert.Equal(0, ctx.PasswordValidator.Calls);

        // an application without elevation only has the link of the email
        ctx = CreateContext(user, withElevation: false);
        Assert.Equal("RequiresElevation", SetPassword(ctx)?.Code);
        Assert.Empty(ctx.Connection.ManipulateRowCalls);
    }

    [Fact]
    public void ChangePassword_Post_Returns_Error_For_Null_Request()
    {
        var ctx = CreateContext();
        var result = ctx.Page.ChangePassword(null!, ctx.Cache, ctx.PasswordValidator,
            new NullPasswordStrengthValidator(), ctx.UserRetrieve, Options.Create(new MembershipSettings()),
            Options.Create(new EnvironmentSettings()), NullTextLocalizer.Instance);

        Assert.NotNull(result.Data.Error);
    }

    [Fact]
    public void ResetPassword_Get_Returns_Page_For_Valid_Token()
    {
        var user = CreateUser();
        var ctx = CreateContext(connectionUser: user);
        var token = ctx.Page.GenerateResetPasswordTokenExposed(user);

        var result = ctx.Page.ResetPassword(token, new MockSqlConnections { OnNewByKey = _ => ctx.Connection },
            NullTextLocalizer.Instance, Options.Create(new MembershipSettings()));

        var pageResult = Assert.IsType<ModulePageResult>(result);
        Assert.Contains("ResetPasswordPage.js", pageResult.Model.Module);
    }

    [Fact]
    public void ResetPassword_Get_Returns_Error_For_Invalid_Token()
    {
        var ctx = CreateContext();
        var result = ctx.Page.ResetPassword("invalidtoken",
            new MockSqlConnections { OnNewByKey = _ => ctx.Connection },
            NullTextLocalizer.Instance, Options.Create(new MembershipSettings()));

        var viewResult = Assert.IsType<ViewResult>(result);
        Assert.IsType<ValidationError>(viewResult.ViewData.Model);
    }

    [Fact]
    public void ResetPassword_Get_Returns_Error_For_Expired_Token()
    {
        var ctx = CreateContext();
        var token = ctx.Provider.CreateProtector("ResetPassword").ProtectBinary(bw =>
        {
            bw.Write(DateTime.UtcNow.AddHours(-1).ToBinary());
            bw.Write("1");
            bw.Write(0);
        });

        var result = ctx.Page.ResetPassword(token,
            new MockSqlConnections { OnNewByKey = _ => ctx.Connection },
            NullTextLocalizer.Instance, Options.Create(new MembershipSettings()));

        var viewResult = Assert.IsType<ViewResult>(result);
        Assert.IsType<ValidationError>(viewResult.ViewData.Model);
    }

    [Fact]
    public void ResetPassword_Get_Returns_Error_When_User_Not_Found()
    {
        var ctx = CreateContext();
        var user = CreateUser();
        var token = ctx.Page.GenerateResetPasswordTokenExposed(user);

        var result = ctx.Page.ResetPassword(token,
            new MockSqlConnections { OnNewByKey = _ => ctx.Connection },
            NullTextLocalizer.Instance, Options.Create(new MembershipSettings()));

        var viewResult = Assert.IsType<ViewResult>(result);
        Assert.IsType<ValidationError>(viewResult.ViewData.Model);
    }

    [Fact]
    public void ResetPassword_Get_Returns_Error_When_Nonce_Mismatch()
    {
        var user = CreateUser();
        var ctx = CreateContext(connectionUser: user);
        var token = ctx.Provider.CreateProtector("ResetPassword").ProtectBinary(bw =>
        {
            bw.Write(DateTime.UtcNow.AddHours(1).ToBinary());
            bw.Write("1");
            bw.Write(12345);
        });

        var result = ctx.Page.ResetPassword(token,
            new MockSqlConnections { OnNewByKey = _ => ctx.Connection },
            NullTextLocalizer.Instance, Options.Create(new MembershipSettings()));

        var viewResult = Assert.IsType<ViewResult>(result);
        Assert.IsType<ValidationError>(viewResult.ViewData.Model);
    }

    [Fact]
    public void ResetPassword_Post_Resets_Password_For_Valid_Token()
    {
        var user = CreateUser();
        var ctx = CreateContext(connectionUser: user);
        var token = ctx.Page.GenerateResetPasswordTokenExposed(user);

        var result = ctx.Page.ResetPassword(new ResetPasswordRequest
        {
            Token = token,
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()),
            Options.Create(new MembershipSettings()));

        Assert.Null(result.Data.Error);
        Assert.True(result.Data.RedirectHome);
    }

    [Fact]
    public void ResetPassword_Post_Returns_Error_For_Invalid_Token()
    {
        var ctx = CreateContext();
        var result = ctx.Page.ResetPassword(new ResetPasswordRequest
        {
            Token = "invalidtoken",
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()),
            Options.Create(new MembershipSettings()));

        Assert.NotNull(result.Data.Error);
    }

    [Fact]
    public void ResetPassword_Post_Returns_Error_For_Expired_Token()
    {
        var ctx = CreateContext(connectionUser: CreateUser());
        var token = ctx.Provider.CreateProtector("ResetPassword").ProtectBinary(bw =>
        {
            bw.Write(DateTime.UtcNow.AddHours(-1).ToBinary());
            bw.Write("1");
            bw.Write(0);
        });

        var result = ctx.Page.ResetPassword(new ResetPasswordRequest
        {
            Token = token,
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()),
            Options.Create(new MembershipSettings()));

        Assert.NotNull(result.Data.Error);
    }

    [Fact]
    public void ResetPassword_Post_Returns_Error_When_Confirmation_Mismatch()
    {
        var user = CreateUser();
        var ctx = CreateContext(connectionUser: user);
        var token = ctx.Page.GenerateResetPasswordTokenExposed(user);

        var result = ctx.Page.ResetPassword(new ResetPasswordRequest
        {
            Token = token,
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Other1234!"
        }, ctx.Cache, new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()),
            Options.Create(new MembershipSettings()));

        Assert.NotNull(result.Data.Error);
    }

    // an application that doesn't register the service may not know how to check its hashes
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void New_Passwords_Are_Hashed_With_The_Service_Only_When_It_Is_Registered(bool registered)
    {
        const string password = "Abcd1234!";
        var service = new PasswordHashService(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
        var user = CreateUser();
        var ctx = CreateContext(new MockUserDefinition("1", "user"), user, passwordHash: registered ? service : null);

        Assert.Null(ctx.Page.ChangePassword(new ChangePasswordRequest { OldPassword = "old", NewPassword = password, ConfirmPassword = password },
            ctx.Cache, ctx.PasswordValidator, new NullPasswordStrengthValidator(), ctx.UserRetrieve,
            Options.Create(new MembershipSettings()), Options.Create(new EnvironmentSettings()), NullTextLocalizer.Instance).Data.Error);
        Assert.Null(ctx.Page.ResetPassword(new ResetPasswordRequest
        {
            Token = ctx.Page.GenerateResetPasswordTokenExposed(user),
            NewPassword = password,
            ConfirmPassword = password
        }, ctx.Cache, new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()), Options.Create(new MembershipSettings())).Data.Error);

        var saved = ctx.Connection.ManipulateRowCalls.Select(x => (MockUserRow)x.Row).ToArray();
        Assert.Equal(2, saved.Length);
        foreach (var row in saved)
        {
            Assert.Equal(registered ? PasswordVerification.Success : PasswordVerification.SuccessRehashNeeded,
                service.Verify(password, row.PasswordHash, row.PasswordSalt));
            Assert.Equal(registered ? PasswordHashService.SaltInHash.Length : 5, row.PasswordSalt!.Length);
        }
    }

    [Fact]
    public void ResetPassword_Post_Returns_Error_For_Null_Request()
    {
        var ctx = CreateContext();
        var result = ctx.Page.ResetPassword(null!, ctx.Cache,
            new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()),
            Options.Create(new MembershipSettings()));

        Assert.NotNull(result.Data.Error);
    }

    [Fact]
    public void ResetPassword_Post_Returns_Error_When_User_Not_Found()
    {
        var ctx = CreateContext();
        var user = CreateUser();
        var token = ctx.Page.GenerateResetPasswordTokenExposed(user);

        var result = ctx.Page.ResetPassword(new ResetPasswordRequest
        {
            Token = token,
            NewPassword = "Abcd1234!",
            ConfirmPassword = "Abcd1234!"
        }, ctx.Cache, new MockSqlConnections { OnNewByKey = _ => ctx.Connection }, NullTextLocalizer.Instance,
            new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()),
            Options.Create(new MembershipSettings()));

        Assert.NotNull(result.Data.Error);
    }
}
