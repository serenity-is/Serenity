using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using System.IO;
using System.Net;
using System.Threading;
using System.Threading.RateLimiting;

namespace Serenity.Extensions;

public class AccountRateLimiterTests
{
    private static ServiceProvider CreateServices(Action<AccountRateLimitOptions>? configure = null)
    {
        var services = new ServiceCollection();
        services.AddOptions();
        services.AddLogging();
        services.Configure<AccountRateLimitOptions>(o => configure?.Invoke(o));
        services.AddAccountRateLimiter();
        return services.BuildServiceProvider();
    }

    private static PartitionedRateLimiter<HttpContext> GetLimiter(IServiceProvider services)
    {
        return services.GetRequiredService<IOptions<RateLimiterOptions>>().Value.GlobalLimiter!;
    }

    private static DefaultHttpContext Request(IServiceProvider services, string path,
        string method = "POST", string ip = "10.0.0.1")
    {
        var context = new DefaultHttpContext { RequestServices = services };
        context.Request.Method = method;
        context.Request.Path = path;
        context.Connection.RemoteIpAddress = IPAddress.Parse(ip);
        return context;
    }

    private static int CountAcquired(PartitionedRateLimiter<HttpContext> limiter, Func<HttpContext> request, int attempts)
    {
        var acquired = 0;
        for (var i = 0; i < attempts; i++)
        {
            using var lease = limiter.AttemptAcquire(request());
            if (lease.IsAcquired)
                acquired++;
        }
        return acquired;
    }

    private static ServiceProvider CreateServicesWithOwnLimiter(bool before, Func<OnRejectedContext, CancellationToken, ValueTask> onRejected)
    {
        var services = new ServiceCollection();
        services.AddOptions();
        services.AddLogging();
        services.Configure<AccountRateLimitOptions>(o => o.PermitLimit = 3);
        if (!before)
            services.AddAccountRateLimiter();
        services.AddRateLimiter(o =>
        {
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(x =>
                RateLimitPartition.GetFixedWindowLimiter("all", _ => new() { PermitLimit = 5, Window = TimeSpan.FromHours(1) }));
            o.OnRejected = onRejected;
        });
        if (before)
            services.AddAccountRateLimiter();
        return services.BuildServiceProvider();
    }

    [Fact]
    public void A_Limiter_That_Is_Set_Before_Applies_Too()
    {
        Func<OnRejectedContext, CancellationToken, ValueTask> onRejected = (_, _) => ValueTask.CompletedTask;
        var services = CreateServicesWithOwnLimiter(before: true, onRejected);
        var limiter = GetLimiter(services);

        // the limit of the application, for a path that the account limiter leaves alone
        Assert.Equal(5, CountAcquired(limiter, () => Request(services, "/Services/Test"), 8));
        Assert.Same(onRejected, services.GetRequiredService<IOptions<RateLimiterOptions>>().Value.OnRejected);

        // the limit of the accounts, which is lower
        services = CreateServicesWithOwnLimiter(before: true, onRejected);
        limiter = GetLimiter(services);
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login"), 4));
    }

    [Fact]
    public void A_Limiter_That_Is_Set_After_Replaces_It()
    {
        Func<OnRejectedContext, CancellationToken, ValueTask> onRejected = (_, _) => ValueTask.CompletedTask;
        var services = CreateServicesWithOwnLimiter(before: false, onRejected);

        Assert.Equal(5, CountAcquired(GetLimiter(services), () => Request(services, "/Account/Login"), 8));
        Assert.Same(onRejected, services.GetRequiredService<IOptions<RateLimiterOptions>>().Value.OnRejected);
    }

    [Fact]
    public void It_Is_Registered_Once_When_Called_Again()
    {
        var services = new ServiceCollection();
        services.AddAccountRateLimiter();
        services.AddAccountServices();

        Assert.Single(services, x => x.ImplementationType?.Name == "AccountRateLimiterSetup");
    }

    [Fact]
    public void Limits_Post_To_Login_Per_Ip()
    {
        var services = CreateServices(o => o.PermitLimit = 3);
        var limiter = GetLimiter(services);

        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login"), 5));
        // another IP has its own limit
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login", ip: "10.0.0.2"), 5));
    }

    [Fact]
    public void The_Addresses_Of_An_IPv6_Network_Share_A_Limit()
    {
        var services = CreateServices(o => o.PermitLimit = 3);
        var limiter = GetLimiter(services);

        var next = 0;
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login", ip: $"2001:db8:1:2:{++next:x}::{next:x}"), 5));
        // another network has its own limit
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login", ip: "2001:db8:1:3::1"), 5));
        // an IPv4 address is the same one when it comes as an IPv6 one, and not in a network with the others
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login", ip: "::ffff:10.0.0.1"), 5));
        Assert.Equal(0, CountAcquired(limiter, () => Request(services, "/Account/Login", ip: "10.0.0.1"), 5));
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login", ip: "::ffff:10.0.0.2"), 5));
    }

    [Fact]
    public void Each_Path_Has_Its_Own_Limit_And_Matching_Ignores_Case_And_Trailing_Slash()
    {
        var services = CreateServices(o => o.PermitLimit = 2);
        var limiter = GetLimiter(services);

        Assert.Equal(2, CountAcquired(limiter, () => Request(services, "/account/login/"), 4));
        Assert.Equal(2, CountAcquired(limiter, () => Request(services, "/Account/ForgotPassword"), 4));
    }

    [Fact]
    public void Limits_The_Token_Endpoint_With_A_Higher_Limit()
    {
        var services = CreateServices();
        var limiter = GetLimiter(services);

        Assert.Equal(60, CountAcquired(limiter, () => Request(services, "/connect/token"), 70));
        Assert.Equal(20, CountAcquired(limiter, () => Request(services, "/Account/Login"), 70));
    }

    [Fact]
    public void Limits_The_External_Logins_That_Are_Started()
    {
        var services = CreateServices();
        var limiter = GetLimiter(services);

        Assert.Equal(100, CountAcquired(limiter, () => Request(services, "/Account/ExternalLogin"), 120));
        // the user comes back from the provider with a request that isn't counted
        Assert.Equal(70, CountAcquired(limiter, () => Request(services, "/callback/login/google"), 70));
    }

    [Theory]
    [InlineData("GET", "/Account/Login")]
    [InlineData("POST", "/Account/AccessDenied")]
    [InlineData("POST", "/Services/Northwind/Order/List")]
    public void Does_Not_Limit_Other_Requests(string method, string path)
    {
        var services = CreateServices(o => o.PermitLimit = 1);
        var limiter = GetLimiter(services);

        Assert.Equal(5, CountAcquired(limiter, () => Request(services, path, method), 5));
    }

    [Fact]
    public void Does_Not_Limit_When_Disabled()
    {
        var services = CreateServices(o => { o.PermitLimit = 1; o.Enabled = false; });
        var limiter = GetLimiter(services);

        Assert.Equal(5, CountAcquired(limiter, () => Request(services, "/Account/Login"), 5));
    }

    [Fact]
    public void Uses_Configured_Paths()
    {
        var services = CreateServices(o => { o.PermitLimit = 1; o.Paths = new() { ["/Custom/Login/"] = new() }; });
        var limiter = GetLimiter(services);

        Assert.Equal(1, CountAcquired(limiter, () => Request(services, "/custom/login"), 3));
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Login"), 3));
    }

    [Fact]
    public void Path_Overrides_Global_Limit_And_Zero_Disables_Path()
    {
        var services = CreateServices(o =>
        {
            o.PermitLimit = 2;
            o.Paths["/Account/SignUp"] = new() { PermitLimit = 1 };
            o.Paths["/Account/Elevate"] = new() { PermitLimit = 0 };
        });
        var limiter = GetLimiter(services);

        Assert.Equal(1, CountAcquired(limiter, () => Request(services, "/Account/SignUp"), 3));
        Assert.Equal(3, CountAcquired(limiter, () => Request(services, "/Account/Elevate"), 3));
        Assert.Equal(2, CountAcquired(limiter, () => Request(services, "/Account/Login"), 3));
    }

    [Fact]
    public void Configuration_Is_Merged_Into_Default_Paths()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["AccountRateLimit:Paths:/Account/SignUp:PermitLimit"] = "5",
            ["AccountRateLimit:Paths:/Custom/Action:WindowSeconds"] = "30"
        }).Build();

        var options = new AccountRateLimitOptions();
        configuration.GetSection(AccountRateLimitOptions.SectionKey).Bind(options);

        Assert.Equal(8, options.Paths.Count);
        Assert.Equal(5, options.Paths["/account/signup"].PermitLimit);
        Assert.Null(options.Paths["/Account/Login"].PermitLimit);
        Assert.Equal(30, options.Paths["/Custom/Action"].WindowSeconds);
    }

    [Fact]
    public async Task Rejected_Response_Is_429_With_Service_Error()
    {
        var services = CreateServices(o => o.PermitLimit = 1);
        var options = services.GetRequiredService<IOptions<RateLimiterOptions>>().Value;

        var context = Request(services, "/Account/Login");
        context.Response.Body = new MemoryStream();
        using (options.GlobalLimiter!.AttemptAcquire(context)) { }
        using var lease = options.GlobalLimiter.AttemptAcquire(context);
        Assert.False(lease.IsAcquired);

        await options.OnRejected!(new OnRejectedContext { HttpContext = context, Lease = lease },
            TestContext.Current.CancellationToken);

        Assert.Equal(StatusCodes.Status429TooManyRequests, context.Response.StatusCode);
        context.Response.Body.Position = 0;
        var response = JSON.Parse<ServiceResponse>(new StreamReader(context.Response.Body).ReadToEnd());
        Assert.Equal("TooManyRequests", response.Error?.Code);
        Assert.False(string.IsNullOrEmpty(response.Error?.Message));

        // a form shows the answer as a page
        context.Request.Headers.Accept = "text/html,*/*;q=0.8";
        context.Response.Body = new MemoryStream();
        await options.OnRejected(new OnRejectedContext { HttpContext = context, Lease = lease },
            TestContext.Current.CancellationToken);

        Assert.StartsWith("text/plain", context.Response.ContentType);
        context.Response.Body.Position = 0;
        Assert.Equal(response.Error.Message, new StreamReader(context.Response.Body).ReadToEnd());
    }
}
