using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.ApplicationModels;
using Microsoft.AspNetCore.Mvc.ApplicationParts;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Threading;

namespace Serenity.Services;

/// <summary>
/// Runs services in the real MVC pipeline, as the order of the filters and
/// the inherited attributes are determined by MVC itself.
/// </summary>
public class ServicePipelineTests
{
    public class TestRequest : ServiceRequest
    {
        public string? Text { get; set; }
    }

    public class TestResponse : ServiceResponse
    {
        public string? Text { get; set; }
    }

    [Route("Plain/[action]"), ConnectionKey("Test"), ServiceAuthorize("Granted")]
    public class PlainEndpoint : ServiceEndpoint
    {
        [HttpPost, JsonRequest]
        public TestResponse Echo(TestRequest request) => new() { Text = request?.Text ?? "null" };

        [HttpPost, JsonRequest]
        public TestResponse Save(IUnitOfWork uow, TestRequest request) => new() { Text = uow is null ? null : request?.Text };

        [HttpPost]
        public async Task<TestResponse> Wait()
        {
            HttpContext.RequestServices.GetRequiredService<TaskCompletionSource>().SetResult();
            await Task.Delay(TimeSpan.FromSeconds(30), HttpContext.RequestAborted);
            return new();
        }
    }

    [Route("TwoLevels/[action]"), ServiceAuthorize("Missing")]
    public class TwoLevelsEndpoint : ServiceEndpoint
    {
        [HttpPost, ServiceAuthorize("Missing")]
        public TestResponse Read() => new() { Text = "read" };

        [HttpPost, ServiceAuthorize("Granted")]
        public TestResponse Overridden() => new() { Text = "read" };
    }

    public class OtherAuthorizeAttribute(object permission) : ServiceAuthorizeAttribute(permission)
    {
    }

    public abstract class BaseEndpoint : ServiceEndpoint
    {
        [HttpPost, OtherAuthorize("Granted")]
        public virtual TestResponse Read() => new() { Text = "read" };

        [HttpPost, ServiceAuthorize("Missing")]
        public virtual TestResponse Relaxed() => new() { Text = "read" };
    }

    [Route("Derived/[action]"), ServiceAuthorize("Granted")]
    public class DerivedEndpoint : BaseEndpoint
    {
        [ServiceAuthorize("Missing")]
        public override TestResponse Read() => base.Read();

        [ServiceAuthorize("Granted")]
        public override TestResponse Relaxed() => base.Relaxed();
    }

    /// <summary>One instance for all the places that use it, as it is a service.</summary>
    public class SharedAuthorizeAttribute() : ServiceAuthorizeAttribute("Missing")
    {
    }

    [Route("Shared/[action]"), ServiceFilter(typeof(SharedAuthorizeAttribute))]
    public class SharedEndpoint : ServiceEndpoint
    {
        [HttpPost, ServiceFilter(typeof(SharedAuthorizeAttribute))]
        public TestResponse Read() => new() { Text = "read" };

        [HttpPost, ServiceAuthorize("Granted")]
        public TestResponse Overridden() => new() { Text = "read" };
    }

    /// <summary>Adds one instance to both the class and its actions.</summary>
    [AttributeUsage(AttributeTargets.Class)]
    public class AuthorizeBothLevelsAttribute(string permission) : Attribute, IControllerModelConvention
    {
        public void Apply(ControllerModel controller)
        {
            var attribute = new ServiceAuthorizeAttribute(permission);
            controller.Filters.Add(attribute);
            foreach (var action in controller.Actions)
                action.Filters.Insert(0, attribute);
        }
    }

    [Route("BothLevels/[action]"), AuthorizeBothLevels("Missing")]
    public class BothLevelsEndpoint : ServiceEndpoint
    {
        [HttpPost]
        public TestResponse Read() => new() { Text = "read" };

        [HttpPost, OtherAuthorize("Granted")]
        public TestResponse Other() => new() { Text = "read" };
    }

    [Route("BothLevelsGranted/[action]"), AuthorizeBothLevels("Granted"), OtherAuthorize("Missing")]
    public class BothLevelsGrantedEndpoint : ServiceEndpoint
    {
        [HttpPost]
        public TestResponse Read() => new() { Text = "read" };

        [HttpPost, OtherAuthorize("Granted")]
        public TestResponse Other() => new() { Text = "read" };
    }

    private class Controllers(Type[] types) : IApplicationFeatureProvider<ControllerFeature>
    {
        public void PopulateFeature(IEnumerable<ApplicationPart> parts, ControllerFeature feature)
        {
            feature.Controllers.Clear();
            foreach (var type in types)
                feature.Controllers.Add(type.GetTypeInfo());
        }
    }

    private sealed class ErrorLogger : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Errors { get; } = new();

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public ILogger CreateLogger(string categoryName) => this;
        public void Dispose() { }
        public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Error;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (IsEnabled(logLevel))
                Errors.Enqueue(formatter(state, exception) + exception);
        }
    }

    private sealed class Host : IAsyncDisposable
    {
        private readonly WebApplication app;

        public ErrorLogger Logger { get; } = new();
        public TaskCompletionSource ActionStarted { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public int ConnectionCount;
        public HttpClient Client { get; }

        private Host()
        {
            var builder = WebApplication.CreateSlimBuilder(new WebApplicationOptions { EnvironmentName = "Production" });
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Logging.ClearProviders().AddProvider(Logger);
            builder.Services.AddSingleton(ActionStarted);
            builder.Services.AddSingleton<ITextLocalizer>(NullTextLocalizer.Instance);
            builder.Services.AddSingleton<IPermissionService>(new MockPermissions(x => x == "Granted"));
            builder.Services.AddSingleton<ISqlConnections>(new MockSqlConnections
            {
                OnNewByKey = _ =>
                {
                    Interlocked.Increment(ref ConnectionCount);
                    return new MockDbConnection();
                }
            });
            builder.Services.AddSingleton<SharedAuthorizeAttribute>();
            builder.Services.AddServiceEndpointConventions();
            builder.Services.AddControllers().ConfigureApplicationPartManager(x => x.FeatureProviders.Add(new Controllers(
                [typeof(PlainEndpoint), typeof(TwoLevelsEndpoint), typeof(DerivedEndpoint), typeof(SharedEndpoint),
                    typeof(BothLevelsEndpoint), typeof(BothLevelsGrantedEndpoint)])));
            app = builder.Build();
            app.MapControllers();
            Client = new HttpClient();
        }

        public static async Task<Host> Start()
        {
            var host = new Host();
            await host.app.StartAsync();
            host.Client.BaseAddress = new Uri(host.app.Urls.First());
            return host;
        }

        public Task<HttpResponseMessage> Post(string url, string? body = null, string? contentType = "application/json")
        {
            var content = new ByteArrayContent(Encoding.UTF8.GetBytes(body ?? ""));
            if (contentType != null)
                content.Headers.ContentType = MediaTypeHeaderValue.Parse(contentType);
            return Client.PostAsync(url, content);
        }

        public async ValueTask DisposeAsync()
        {
            Client.Dispose();
            // waits for the running requests, unlike DisposeAsync
            await app.StopAsync();
            await app.DisposeAsync();
        }
    }

    [Theory]
    [InlineData("TwoLevels/Read", 400)]
    [InlineData("TwoLevels/Overridden", 200)]
    [InlineData("Derived/Read", 400)]
    [InlineData("Derived/Relaxed", 200)]
    [InlineData("Shared/Read", 400)]
    [InlineData("Shared/Overridden", 200)]
    [InlineData("BothLevels/Read", 400)]
    [InlineData("BothLevels/Other", 400)]
    [InlineData("BothLevelsGranted/Read", 200)]
    [InlineData("BothLevelsGranted/Other", 200)]
    [InlineData("Plain/Echo", 200)]
    public async Task Checks_The_Permissions_Of_All_Levels(string url, int status)
    {
        await using var host = await Host.Start();

        using var response = await host.Post(url, "{}");

        Assert.Equal(status, (int)response.StatusCode);
    }

    [Theory]
    [InlineData("{\"Text\":\"a\"}", "application/json", 200)]
    [InlineData("{\"Text\":\"a\"}", "application/json; charset=\"utf-8\"", 200)]
    [InlineData("{\"Text\":\"a\"}", "application/vnd.api+json", 200)]
    [InlineData("{\"Text\":\"a\"", "application/json", 400)]
    [InlineData("", "application/json", 400)]
    [InlineData("{\"Unknown\":1}", "application/json", 400)]
    [InlineData("{\"Text\":\"a\"}", "application/json; charset=unknown", 200)]
    [InlineData("{\"Text\":\"a\"}", "application/json; charset=utf8", 200)]
    [InlineData("{\"Text\":\"a\"}", "application/jsonp", 415)]
    [InlineData("{\"Text\":\"a\"}", "application/json-seq", 415)]
    [InlineData("{\"Text\":\"a\"}", "text/plain", 415)]
    [InlineData("{\"Text\":\"a\"}", null, 415)]
    [InlineData("", null, 200)]
    [InlineData("other=1", "application/x-www-form-urlencoded", 200)]
    public async Task Answers_By_The_Content_Of_The_Request(string body, string? contentType, int status)
    {
        await using var host = await Host.Start();

        using var response = await host.Post("Plain/Echo", body, contentType);

        Assert.Equal(status, (int)response.StatusCode);
        var text = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        if (status != 200)
        {
            Assert.Contains("\"Error\"", text);
            Assert.DoesNotContain(nameof(TestRequest), text);
        }
    }

    [Theory]
    [InlineData(100)]
    [InlineData(500_000)]
    public async Task Opens_The_Connection_After_The_Request_Is_Received(int textLength)
    {
        await using var host = await Host.Start();
        var body = "{\"Text\":\"" + new string('x', textLength) + "\"}";
        using var client = new TcpClient();
        await client.ConnectAsync(IPAddress.Loopback, host.Client.BaseAddress!.Port, TestContext.Current.CancellationToken);
        using var stream = client.GetStream();

        await stream.WriteAsync(Encoding.ASCII.GetBytes("POST /Plain/Save HTTP/1.1\r\nHost: localhost\r\n" +
            $"Content-Type: application/json\r\nConnection: close\r\nContent-Length: {body.Length}\r\n\r\n" + body[..50]),
            TestContext.Current.CancellationToken);

        // another request that is complete shows that the server had the time to begin with the first one
        using (var other = await host.Post("Plain/Save", "{}"))
            Assert.Equal(HttpStatusCode.OK, other.StatusCode);
        Assert.Equal(1, host.ConnectionCount);

        await stream.WriteAsync(Encoding.ASCII.GetBytes(body[50..]), TestContext.Current.CancellationToken);
        var response = await new StreamReader(stream).ReadToEndAsync(TestContext.Current.CancellationToken);

        Assert.StartsWith("HTTP/1.1 200", response);
        Assert.Contains(new string('x', textLength), response.Replace("\r\n", ""));
        Assert.Equal(2, host.ConnectionCount);
    }

    [Fact]
    public async Task Does_Not_Log_An_Error_When_The_Client_Cancels()
    {
        await using var host = await Host.Start();
        using var cancel = new CancellationTokenSource();

        var request = host.Client.PostAsync("Plain/Wait", null, cancel.Token);
        await host.ActionStarted.Task.WaitAsync(TimeSpan.FromSeconds(20), TestContext.Current.CancellationToken);
        cancel.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);

        // waits for the requests that are still running
        await host.DisposeAsync();
        if (!host.Logger.Errors.IsEmpty)
            Assert.Fail(string.Join("\n", host.Logger.Errors));
    }
}
