using System.Data.Common;

namespace Serenity.Testing;

public class SqlIntegrationConnectionsTests
{
    private static DbConnectionStringBuilder Build(string provider, string host, int portIncrement) => new()
    {
        ConnectionString = SqlIntegrationConnections.BuildConnectionString(provider, host, "x", user: null, portIncrement)
    };

    [Theory]
    [InlineData("SqlServer", "Server", "db,11433")]
    [InlineData("Postgres", "Port", "15432")]
    [InlineData("MySql", "Port", "13306")]
    [InlineData("Oracle", "Data Source", "//db:11521/XEPDB1")]
    [InlineData("Firebird", "Port", "13050")]
    public void PortIncrement_Is_Added_To_Default_Port(string provider, string key, string expected)
    {
        Assert.Equal(expected, Build(provider, "db", 10000)[key]);
    }

    [Theory]
    [InlineData("SqlServer", "Server", "db,2000")]
    [InlineData("Postgres", "Port", "2000")]
    [InlineData("MySql", "Port", "2000")]
    [InlineData("Oracle", "Data Source", "//db:2000/XEPDB1")]
    [InlineData("Firebird", "Port", "2000")]
    public void PortIncrement_Is_Not_Added_To_Port_Of_Host(string provider, string key, string expected)
    {
        Assert.Equal(expected, Build(provider, "db:2000", 10000)[key]);
    }

    [Theory]
    [InlineData("db", 0, "db")]
    [InlineData(@".\SqlExpress", 10000, @".\SqlExpress")]
    [InlineData(@".\SqlExpress:1345", 10000, @".\SqlExpress,1345")]
    public void SqlServer_Keeps_Host_Without_Increment_And_Named_Instances(string host, int portIncrement, string expected)
    {
        Assert.Equal(expected, Build("SqlServer", host, portIncrement)["Server"]);
    }
}
