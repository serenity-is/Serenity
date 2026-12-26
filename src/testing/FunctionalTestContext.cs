using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using System.Data.Common;
using System.IO;
using System.Net;
using System.Net.Sockets;

namespace Serenity.Testing;

/// <summary>
///   Boots <typeparamref name="TStartup"/> in-process on a random HTTPS port
///   with an in-memory SQLite database, so Playwright (or other functional)
///   tests can drive the real application without any external service.
///   The derived class only has to tell where the web project lives and which
///   connection keys the application uses.
/// </summary>
/// <typeparam name="TStartup">The application's Startup class.</typeparam>
public abstract class FunctionalTestContext<TStartup> : IDisposable, ISerenityTestApp
    where TStartup : class
{
    private static readonly MethodInfo configureServicesMethod = GetStartupMethod("ConfigureServices", typeof(IServiceCollection))
        ?? throw new InvalidOperationException($"{typeof(TStartup).Name} has no ConfigureServices(IServiceCollection) method");

    // looked up with WebApplication argument type, so it matches both Configure(IApplicationBuilder, ...) and Configure(WebApplication, ...)
    private static readonly MethodInfo configureMethod = GetStartupMethod("Configure", typeof(WebApplication), typeof(IWebHostEnvironment))
        ?? throw new InvalidOperationException($"{typeof(TStartup).Name} has no Configure(IApplicationBuilder or WebApplication, IWebHostEnvironment) method");

    // the providers of the running applications, as each one sets its own as the default for the process when it starts
    private static readonly List<IRowFieldsProvider> rowFieldsProviders = [];

    private bool disposed;
    private IServer server;
    private WebApplication app;
    private MemoryDbBase database;
    private TestUserSettings testUsers;
    private string webProjectPath;
    private Uri appUri;
    private string ownEmailPickupPath;
    private readonly List<string> clearedConnections = [];

    protected FunctionalTestContext()
    {
        // load testsettings.json / testsettings.machine.json (TestUsers) eagerly,
        // so the TestUser defaults are applied before any test runs
        _ = TestUsers;
    }

    private static MethodInfo GetStartupMethod(string name, params Type[] parameters) =>
        typeof(TStartup).GetMethod(name, BindingFlags.Public | BindingFlags.Instance, null, parameters, null);

    /// <summary>
    ///   Absolute path of the web project folder (the folder with appsettings.json
    ///   and wwwroot). Override it, or set the SERENITY_TEST_WEB_PROJECT
    ///   environment variable (useful on CI).
    /// </summary>
    protected virtual string ResolveWebProjectPath()
    {
        var overridden = Environment.GetEnvironmentVariable("SERENITY_TEST_WEB_PROJECT");
        if (!string.IsNullOrWhiteSpace(overridden))
            return Path.GetFullPath(overridden);

        throw new InvalidOperationException(
            $"{GetType().Name} must override ResolveWebProjectPath() or set the " +
            "SERENITY_TEST_WEB_PROJECT environment variable.");
    }

    /// <summary>Creates the in-memory database with the application's connection keys.</summary>
    protected abstract MemoryDbBase CreateDatabase();

    /// <summary>
    ///   Configuration applied on top of the web project's appsettings.json, e.g.
    ///   to disable background jobs. Connection strings are added automatically;
    ///   null values remove a key.
    /// </summary>
    protected virtual IDictionary<string, string> TestSettings { get; } = new Dictionary<string, string>
    {
        ["BackgroundJobs:Enabled"] = "False",
        ["StartNodeScripts"] = null
    };

    /// <summary>
    ///   Whether the application may use the real database of a connection key in its settings files, which
    ///   <see cref="CreateDatabase"/> has no database for. By default it may not: the connection string of such a key is
    ///   empty in the application, unless <see cref="TestSettings"/> has one, so that a test never writes to a real
    ///   database. Override it for the keys that the tests use on purpose, or add a database for the key.
    /// </summary>
    /// <param name="connectionKey">The connection key.</param>
    protected virtual bool AllowRealConnection(string connectionKey) => false;

    /// <summary>
    ///   Folder where the application writes its emails, instead of sending them with the mail server in its settings files.
    ///   By default it is one in the temporary folder, which is deleted with the context. "SmtpSettings:Host" or
    ///   "SmtpSettings:PickupPath" in <see cref="TestSettings"/> override it.
    /// </summary>
    public virtual string EmailPickupPath => ownEmailPickupPath ??=
        Path.Combine(Path.GetTempPath(), "SerenityTestEmails-" + Guid.NewGuid().ToString("N"));

    /// <summary>Adds the web project's own configuration files.</summary>
    protected virtual void ConfigureAppConfiguration(IConfigurationBuilder configuration)
    {
        configuration.AddJsonFile("appsettings.bundles.json", optional: true);
        configuration.AddJsonFile("appsettings.machine.json", optional: true);
    }

    /// <summary>
    ///   Extra middleware/endpoints inserted before the application's own pipeline.
    ///   Override and call the base to keep the test login/callback endpoints.
    /// </summary>
    public virtual void ConfigureTestPipeline(IApplicationBuilder app)
    {
        // not using app.Map here, as it moves "/test-session-login" to Request.PathBase, and as this runs
        // before UseAuthentication, the cookie handler would issue the cookie for that path only
        app.Use(async (httpContext, next) =>
        {
            if (!httpContext.Request.Path.StartsWithSegments("/test-session-login", out var remaining) ||
                !remaining.HasValue)
            {
                await next();
                return;
            }

            var username = remaining.ToString()[1..];
            var principal = httpContext.RequestServices.GetRequiredService<IUserClaimCreator>()
                .CreatePrincipal(username, authType: "Test");
            await httpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, principal);
            await httpContext.Response.WriteAsync(remaining);
        });

        app.Map("/test/callback", branch =>
        {
            branch.Run(async httpContext =>
            {
                OpenIdTestCallback?.Invoke(null, httpContext.Request.QueryString.ToString());
                await httpContext.Response.WriteAsync("OK");
            });
        });
    }

    /// <summary>Raised when the test callback endpoint is hit (OpenId tests).</summary>
    public EventHandler<string> OpenIdTestCallback { get; set; }

    /// <summary>Services of the running application.</summary>
    public virtual IServiceProvider Services
    {
        get
        {
            EnsureServer();
            return app?.Services;
        }
    }

    /// <summary>The running server.</summary>
    public IServer Server
    {
        get
        {
            EnsureServer();
            return server;
        }
    }

    /// <summary>Base uri (random HTTPS port) of the running application.</summary>
    public Uri AppUri
    {
        get
        {
            EnsureServer();
            return appUri;
        }
    }

    /// <summary>Absolute path of the web project (content root).</summary>
    public virtual string WebProjectPath => webProjectPath ??= ResolveWebProjectPath();

    /// <summary>In-memory database of the application.</summary>
    public MemoryDbBase Database
    {
        get
        {
            EnsureDatabase();
            return database;
        }
    }

    /// <summary>User names used for logins; applied from testsettings files.</summary>
    public TestUserSettings TestUsers
    {
        get
        {
            if (testUsers != null)
                return testUsers;

            testUsers = LoadTestUsers();
            testUsers.Apply();
            return testUsers;
        }
    }

    private static TestUserSettings LoadTestUsers()
    {
        var configuration = new ConfigurationBuilder()
            .AddJsonFile(Path.Combine(AppContext.BaseDirectory, "testsettings.json"), optional: true)
            .AddJsonFile(Path.Combine(AppContext.BaseDirectory, "testsettings.machine.json"), optional: true)
            .Build();

        return configuration.GetSection(TestUserSettings.SectionKey).Get<TestUserSettings>()
            ?? new TestUserSettings();
    }

    /// <summary>Absolute path of the test assembly.</summary>
    protected virtual string GetTestDllPath()
    {
        var location = GetType().Assembly.Location;
        if (!string.IsNullOrEmpty(location))
            return new Uri(location).LocalPath;

        return Environment.CurrentDirectory;
    }

    /// <summary>Folder the test assembly is built into (e.g. artifacts/bin/Project/config).</summary>
    protected virtual string TestProjectRoot => Path.GetDirectoryName(
        Path.GetDirectoryName(Path.GetDirectoryName(GetTestDllPath())));

    private void EnsureDatabase()
    {
        if (database != null)
            return;

        database = CreateDatabase() ?? throw new InvalidOperationException($"{GetType().Name}.CreateDatabase() returned null");
    }

    /// <summary>
    ///   Sets the in-memory database back to its first state. While the application is running, it is the state after the
    ///   application started, e.g. with the tables of its migrations, and the application goes on with the same database.
    /// </summary>
    public void ResetDb()
    {
        if (database == null)
            return;

        if (server != null)
        {
            database.Reset();
            return;
        }

        database.Dispose();
        database = CreateDatabase();
    }

    private void EnsureServer()
    {
        if (server != null)
            return;

        EnsureDepsAndStaticAssetsFiles();
        EnsureDatabase();
        _ = TestUsers; // applies the configured user names before the app starts

        var builder = CreateWebApplicationBuilder();

        using (var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp))
        {
            socket.Bind(new IPEndPoint(IPAddress.Loopback, 0));
            socket.Listen(1);
            var endPoint = (IPEndPoint)socket.LocalEndPoint;

            builder.WebHost.ConfigureKestrel(k =>
            {
                k.Listen(endPoint, o => o.UseHttps());
            });

            appUri = new Uri("https://" + endPoint);
        }

        var startup = Activator.CreateInstance(typeof(TStartup), builder.Configuration, builder.Environment);
        configureServicesMethod.Invoke(startup, [builder.Services]);
        ConfigureTestServices(builder.Services);

        app = builder.Build();
        lock (rowFieldsProviders)
        {
            try
            {
                configureMethod.Invoke(startup, [app, app.Environment]);
            }
            catch (Exception ex) when (clearedConnections.Count > 0)
            {
                throw new InvalidOperationException("The test application couldn't start. The connection strings of " +
                    $"{string.Join(", ", clearedConnections)} are empty in it, as the test database doesn't have these keys. If " +
                    $"that is the reason, add a database for them in {nameof(CreateDatabase)}, or override " +
                    $"{nameof(AllowRealConnection)} to use the real one.", (ex as TargetInvocationException)?.InnerException ?? ex);
            }
            if (app.Services.GetService<IRowFieldsProvider>() is { } provider)
                rowFieldsProviders.Add(provider);
        }
        app.Start();

        server = app.Services.GetRequiredService<IServer>();

        Database.CreateSnapshots();
    }

    /// <summary>
    ///   Registers additional test services. The test pipeline filter is registered
    ///   here as well, so <see cref="ConfigureTestPipeline"/> runs before the
    ///   application's own pipeline.
    /// </summary>
    protected virtual void ConfigureTestServices(IServiceCollection services)
    {
        services.AddTransient<IStartupFilter>(_ => new TestPipelineStartupFilter(ConfigureTestPipeline));
    }

    protected virtual void EnsureDepsAndStaticAssetsFiles()
    {
        var assembly = typeof(TStartup).Assembly;
        if (assembly.EntryPoint == null)
            throw new InvalidOperationException($"Invalid Assembly Endpoint: {assembly.GetName().Name}");

        var baseName = Path.Combine(AppContext.BaseDirectory, assembly.GetName().Name!);

        var depsFile = baseName + ".deps.json";
        if (!File.Exists(depsFile))
            throw new InvalidOperationException($"Missing Deps File: {depsFile}");

        // apps with static web assets disabled only have the Serenity static assets manifest
        var staticAssetsFile = baseName + ".staticwebassets.runtime.json";
        var serenityStaticAssetsFile = baseName + SerenityStaticAssets.ManifestFileSuffix;
        if (!File.Exists(staticAssetsFile) && !File.Exists(serenityStaticAssetsFile))
            throw new InvalidOperationException($"Missing Static Assets File: {serenityStaticAssetsFile} or {staticAssetsFile}");
    }

    /// <summary>Creates the web application builder for the test application.</summary>
    protected virtual WebApplicationBuilder CreateWebApplicationBuilder()
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            Args = [],
            ApplicationName = typeof(TStartup).Assembly.GetName().Name,
            EnvironmentName = Environments.Development,
            ContentRootPath = WebProjectPath
        });

        builder.WebHost.UseStaticWebAssets();
        builder.WebHost.UseSerenityStaticAssets();
        ConfigureAppConfiguration(builder.Configuration);

        DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);

        var settings = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var pair in TestSettings ?? new Dictionary<string, string>())
            settings[pair.Key] = pair.Value;

        void useSqlite(string connectionKey, string connectionString)
        {
            var prefix = "Data:" + connectionKey + ":";
            settings[prefix + "ConnectionString"] = connectionString;
            settings[prefix + "ProviderName"] = "Microsoft.Data.Sqlite";
            // the ones in the settings files are for the server of the application
            settings.TryAdd(prefix + "Dialect", "");
            settings.TryAdd(prefix + "ServerVersion", "");
        }

        foreach (var connection in database.ListConnectionStrings())
        {
            useSqlite(connection.ConnectionKey, connection.ConnectionString);
        }

        // the other connections of the settings files
        clearedConnections.Clear();
        foreach (var section in builder.Configuration.GetSection("Data").GetChildren())
        {
            var key = "Data:" + section.Key + ":ConnectionString";
            if (settings.ContainsKey(key) || string.IsNullOrEmpty(section["ConnectionString"]))
                continue;

            if (database.TryGetConnectionString(section.Key) is { } fallback)
            {
                useSqlite(section.Key, fallback.ConnectionString);
            }
            else if (!AllowRealConnection(section.Key))
            {
                // empty, as the connection strings of the application can't be null
                settings[key] = "";
                clearedConnections.Add(section.Key);
            }
        }

        // the emails go to a folder, unless the test has its own mail server
        if (!settings.TryGetValue("SmtpSettings:Host", out var smtpHost) || string.IsNullOrEmpty(smtpHost))
        {
            settings["SmtpSettings:Host"] = "";
            settings.TryAdd("SmtpSettings:PickupPath", EmailPickupPath);
        }

        builder.Configuration.AddInMemoryCollection(settings);

        return builder;
    }

    private sealed class TestPipelineStartupFilter(Action<IApplicationBuilder> configurePipeline) : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            configurePipeline(app);
            next(app);
        };
    }

    /// <summary>
    ///   Sets the default provider of row fields back to the one of another running application, or to
    ///   the initial one, as the tests that run later can't use the services of this application.
    /// </summary>
    private void RemoveRowFieldsProvider()
    {
        if (app?.Services.GetService<IRowFieldsProvider>() is not { } provider)
            return;

        lock (rowFieldsProviders)
        {
            rowFieldsProviders.Remove(provider);
            var old = RowFieldsProvider.SetDefault(rowFieldsProviders.LastOrDefault() ?? FallbackRowFieldsProvider.Instance);
            if (!ReferenceEquals(old, provider))
                RowFieldsProvider.SetDefault(old);
        }
    }

    private void DeleteOwnEmailPickupPath()
    {
        try
        {
            if (ownEmailPickupPath != null && Directory.Exists(ownEmailPickupPath))
                Directory.Delete(ownEmailPickupPath, recursive: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // it is in the temporary folder, so it may stay
        }
    }

    ~FunctionalTestContext()
    {
        Dispose(false);
    }

    public void Dispose()
    {
        Dispose(true);
        GC.SuppressFinalize(this);
    }

    protected virtual void Dispose(bool disposing)
    {
        if (disposed)
            return;

        if (disposing)
        {
            RemoveRowFieldsProvider();
            database?.Dispose();
            server?.Dispose();
            (app as IHost)?.Dispose();
            DeleteOwnEmailPickupPath();
        }

        disposed = true;
    }
}
