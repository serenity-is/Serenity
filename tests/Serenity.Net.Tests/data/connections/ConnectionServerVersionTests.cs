using Microsoft.Data.Sqlite;
using System.Data.Common;

namespace Serenity.Data;

public class ConnectionServerVersionTests
{
    private const string SqliteProvider = "Microsoft.Data.Sqlite";

    private static DefaultConnectionStrings Strings(string? serverVersion, string dialect = "MySql")
    {
        var options = new ConnectionStringOptions
        {
            ["Test"] = new ConnectionStringEntry { ConnectionString = "cs", ProviderName = "p", Dialect = dialect, ServerVersion = serverVersion }
        };
        return new DefaultConnectionStrings(options);
    }

    [Fact]
    public void The_ServerVersion_Setting_Gives_The_Dialect_Its_Version()
    {
        var info = (ConnectionStringInfo)Strings("8.0.36").TryGetConnectionString("Test")!;
        Assert.Equal(new Version(8, 0, 36), info.Dialect.ServerVersion);
        Assert.True(info.Dialect.CanUseRowNumber);
        Assert.False(info.DetectServerVersion);
        Assert.Null(MySqlDialect.Instance.ServerVersion);
    }

    [Fact]
    public void Without_The_Setting_The_Version_Is_Not_Known()
    {
        var info = (ConnectionStringInfo)Strings(null).TryGetConnectionString("Test")!;
        Assert.Null(info.Dialect.ServerVersion);
        Assert.False(info.Dialect.CanUseRowNumber);
        Assert.False(info.DetectServerVersion);
    }

    [Fact]
    public void Auto_Reads_It_Later()
    {
        var info = (ConnectionStringInfo)Strings("auto").TryGetConnectionString("Test")!;
        Assert.Null(info.Dialect.ServerVersion);
        Assert.True(info.DetectServerVersion);
        Assert.False(info.ServerVersionDetected);
    }

    [Fact]
    public void A_Setting_That_Is_Not_A_Version_Throws()
    {
        var error = Assert.Throws<ArgumentException>(() => Strings("latest").TryGetConnectionString("Test"));
        Assert.Contains("latest", error.Message);
    }

    [Fact]
    public void The_Version_Is_Set_Once()
    {
        var info = new ConnectionStringInfo("Test", "cs", "p", MySqlDialect.Instance) { DetectServerVersion = true };
        Assert.True(info.SetDetectedServerVersion(new Version(8, 0)));
        Assert.False(info.SetDetectedServerVersion(new Version(5, 7)));
        Assert.Equal(new Version(8, 0), info.Dialect.ServerVersion);
        Assert.True(info.ServerVersionDetected);
    }

    private sealed class Strings1(IConnectionString info) : IConnectionStrings
    {
        public IConnectionString? TryGetConnectionString(string connectionKey) => connectionKey == info.ConnectionKey ? info : null;
        public IEnumerable<IConnectionString> ListConnectionStrings() => [info];
    }

    [Fact]
    public void Auto_Reads_The_Version_When_The_First_Connection_Opens()
    {
        DbProviderFactories.RegisterFactory(SqliteProvider, SqliteFactory.Instance);
        var info = new ConnectionStringInfo("Test", "Data Source=:memory:", SqliteProvider, SqliteDialect.Instance) { DetectServerVersion = true };
        var connections = new DefaultSqlConnections(new Strings1(info));

        using (var first = connections.NewByKey("Test"))
        {
            Assert.Null(first.GetDialect().ServerVersion);
            first.Open();
            // this connection and the later ones have the dialect of the version
            Assert.NotNull(first.GetDialect().ServerVersion);
            Assert.True(first.GetDialect().CanUseRowNumber);
        }

        Assert.True(info.ServerVersionDetected);
        var version = info.Dialect.ServerVersion;
        Assert.True(version >= new Version(3, 25));

        using var second = connections.NewByKey("Test");
        Assert.Same(info.Dialect, second.GetDialect());
        second.Open();
        Assert.Same(info.Dialect, second.GetDialect());
    }

    [Fact]
    public void Without_Auto_The_Version_Is_Not_Read()
    {
        DbProviderFactories.RegisterFactory(SqliteProvider, SqliteFactory.Instance);
        var info = new ConnectionStringInfo("Test", "Data Source=:memory:", SqliteProvider, SqliteDialect.Instance);
        using var connection = new DefaultSqlConnections(new Strings1(info)).NewByKey("Test");
        connection.Open();
        Assert.Null(connection.GetDialect().ServerVersion);
        Assert.False(info.ServerVersionDetected);
    }

    [Fact]
    public void Auto_Also_Gives_The_Version_To_A_Connection_That_Was_Created_Before_It_Was_Read()
    {
        DbProviderFactories.RegisterFactory(SqliteProvider, SqliteFactory.Instance);
        var info = new ConnectionStringInfo("Test", "Data Source=:memory:", SqliteProvider, SqliteDialect.Instance) { DetectServerVersion = true };
        var connections = new DefaultSqlConnections(new Strings1(info));

        using var first = connections.NewByKey("Test");
        using var second = connections.NewByKey("Test");
        first.Open();
        second.Open();

        Assert.Same(info.Dialect, second.GetDialect());
        Assert.NotNull(second.GetDialect().ServerVersion);
    }
}
