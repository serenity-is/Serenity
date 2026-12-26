using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using System.IO;

namespace Serenity.Testing;

/// <summary>
/// A test context that only builds the configuration of the application, for a web project folder with the settings.
/// </summary>
internal sealed class SettingsTestContext(string webProjectPath, IDictionary<string, string> testSettings = null,
    string allowedConnection = null) : FunctionalTestContext<SettingsTestContext.TestStartup>
{
    public sealed class TestStartup(IConfiguration configuration, IWebHostEnvironment environment)
    {
        public IConfiguration Configuration { get; } = configuration;
        public IWebHostEnvironment Environment { get; } = environment;

        public void ConfigureServices(IServiceCollection services)
        {
        }

        public void Configure(IApplicationBuilder app, IWebHostEnvironment env)
        {
            throw new NotSupportedException("This application doesn't start.");
        }
    }

    protected override string ResolveWebProjectPath() => Path.GetFullPath(webProjectPath);

    protected override void EnsureDepsAndStaticAssetsFiles()
    {
    }

    protected override MemoryDbBase CreateDatabase()
    {
        var database = new TwoKeysMemoryDb();
        database.Default.FallbackFor.Add("Fallback");
        return database;
    }

    protected override IDictionary<string, string> TestSettings => testSettings ?? base.TestSettings;

    protected override bool AllowRealConnection(string connectionKey) => connectionKey == allowedConnection;

    public IConfiguration BuildConfiguration()
    {
        _ = Database;
        return CreateWebApplicationBuilder().Configuration;
    }
}
