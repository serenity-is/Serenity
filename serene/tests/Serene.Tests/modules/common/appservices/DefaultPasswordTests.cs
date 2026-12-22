using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Serenity.Extensions;
using MyRow = Serene.Administration.UserRow;

namespace Serene.AppServices;

public class DefaultPasswordTests
{
    private const string InitialHash = "rfqpSPYs0ekFlPyvIRTXsdhE/qrTHFF+kKsAUla7pFkXL4BgLGlTe89GDX5DBysenMDj8AqbIZPybqvusyCjwQ";
    private const string InitialSalt = "hJf_F";

    // few rounds, as only the results matter here
    private static readonly PasswordHashService passwordHash = new(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));

    private static MyRow User(string password = "serenity", string source = "site", short isActive = 1)
    {
        var (hash, salt) = passwordHash.Hash(password);
        return new() { Username = "admin", NormalizedUsername = "ADMIN", DisplayName = "admin", Source = source, IsActive = isActive, PasswordHash = hash, PasswordSalt = salt };
    }

    [Fact]
    public void Is_The_One_That_The_Migration_Gives_And_Any_Other_Hash_Of_It()
    {
        Assert.True(DefaultPassword.IsUsedBy(new() { Source = "site", PasswordHash = InitialHash, PasswordSalt = InitialSalt }, passwordHash));
        // set again with a new salt, e.g. on the change password page
        Assert.True(DefaultPassword.IsUsedBy(User(), passwordHash));

        Assert.False(DefaultPassword.IsUsedBy(User("another"), passwordHash));
        Assert.False(DefaultPassword.IsUsedBy(User(source: "ldap"), passwordHash));
        Assert.False(DefaultPassword.IsUsedBy(new() { Source = "site" }, passwordHash));
        Assert.False(DefaultPassword.IsUsedBy(new() { Source = "sign", PasswordHash = "unassigned", PasswordSalt = "unassigned" }, passwordHash));
    }

    [Theory]
    [InlineData("Development", "serenity", false)]
    [InlineData("Production", "serenity", true)]
    // a test server is on the internet too
    [InlineData("Staging", "serenity", true)]
    [InlineData("Production", "another", false)]
    public void Must_Be_Changed_Other_Than_In_Development(string environment, string password, bool expected)
    {
        UsingUser(User(password), (services, sqlConnections) =>
        {
            var retriever = new UserRetrieveService(services.GetRequiredService<ITwoLevelCache>(), sqlConnections, new TestEnvironment(environment), passwordHash: passwordHash);
            Assert.Equal(expected, Assert.IsAssignableFrom<IHasPasswordChangeRequired>(retriever.ByUsername("admin")).PasswordChangeRequired);
        });
    }

    [Fact]
    public void The_Public_Demo_Is_Left_Out()
    {
        var production = new TestEnvironment("Production");
        Assert.True(DefaultPassword.MustChange(User(), production, new(), passwordHash));
        Assert.False(DefaultPassword.MustChange(User(), production, new() { IsPublicDemo = true }, passwordHash));
    }

    [Theory]
    [InlineData("Production", "serenity", 1, 1)]
    [InlineData("Production", "another", 1, 0)]
    [InlineData("Production", "serenity", 0, 0)]
    [InlineData("Development", "serenity", 1, 0)]
    public void Is_Logged_As_A_Warning_At_Startup(string environment, string password, short isActive, int warnings)
    {
        UsingUser(User(password, isActive: isActive), (_, sqlConnections) =>
        {
            var log = new TestLog();
            using var services = new ServiceCollection()
                .AddSingleton<IHostEnvironment>(new TestEnvironment(environment))
                .AddSingleton<ILoggerFactory>(log)
                .AddSingleton(sqlConnections)
                .AddSingleton<IPasswordHashService>(passwordHash)
                .Configure<UserEntityOptions>(x => x.RowType = typeof(MyRow))
                .BuildServiceProvider();
            DefaultPassword.WarnIfInUse(services);
            Assert.Equal(warnings, log.Entries.Count);
            Assert.All(log.Entries, x => Assert.Equal(LogLevel.Warning, x));
        });
    }

    [Fact]
    public void The_Application_Starts_When_The_Check_Fails()
    {
        var log = new TestLog();
        using var services = new ServiceCollection()
            .AddSingleton<IHostEnvironment>(new TestEnvironment("Production"))
            .AddSingleton<ILoggerFactory>(log)
            .AddOptions()
            .BuildServiceProvider();
        DefaultPassword.WarnIfInUse(services);
        Assert.Equal([LogLevel.Error], log.Entries);
    }

    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("DefaultPasswordTests_");
        }
    }

    private static void UsingUser(MyRow user, Action<IServiceProvider, ISqlConnections> test)
    {
        using var services = new ServiceCollection().AddCaching().BuildServiceProvider();
        using var db = new MemoryDb();
        db.CreateTable<MyRow.RowFields>();
        using (var connection = db.NewFor<MyRow>())
            connection.Insert(user);
        test(services, db);
    }

    private sealed class TestEnvironment(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "Test";
        public string ContentRootPath { get; set; } = "";
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = new Microsoft.Extensions.FileProviders.NullFileProvider();
    }

    private sealed class TestLog : ILoggerFactory, ILogger
    {
        public List<LogLevel> Entries { get; } = [];
        public void AddProvider(ILoggerProvider provider) { }
        public ILogger CreateLogger(string categoryName) => this;
        public void Dispose() { }
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) => Entries.Add(logLevel);
    }
}
