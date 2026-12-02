using Microsoft.Data.Sqlite;
using System.Runtime.Loader;

namespace Serenity.CodeGenerator;

public class ProjectDbProvidersTests
{
    /// <summary>The runtime has no database provider, and no deps.json next to this one</summary>
    internal static string AssemblyWithoutProviders => typeof(object).Assembly.Location;

    /// <summary>This assembly references all of the providers, like the one of a project references its own</summary>
    private static string AssemblyWithProviders => typeof(ProjectDbProvidersTests).Assembly.Location;

    [Theory]
    [InlineData("Microsoft.Data.Sqlite", "SqliteFactory")]
    [InlineData("microsoft.data.sqlite", "SqliteFactory")]
    [InlineData("Npgsql", "NpgsqlFactory")]
    [InlineData("FirebirdSql.Data.FirebirdClient", "FirebirdClientFactory")]
    [InlineData("MySqlConnector", "MySqlConnectorFactory")]
    [InlineData("MySql.Data.MySqlClient", "MySqlConnectorFactory")]
    [InlineData("Oracle.ManagedDataAccess.Client", "OracleClientFactory")]
    public void TryLoad_Loads_ProviderOfProject(string providerName, string factoryType)
    {
        Assert.True(ProjectDbProviders.IsKnown(providerName));
        Assert.True(ProjectDbProviders.TryLoad(providerName, [AssemblyWithProviders], null, null, out var factory, out var error), error);
        Assert.Equal(factoryType, factory.GetType().Name);
        Assert.IsType<ProjectLoadContext>(AssemblyLoadContext.GetLoadContext(factory.GetType().Assembly));
        Assert.NotNull(factory.CreateConnection());
    }

    [Fact]
    public void TryLoad_Loads_NativeLibrariesOfProvider()
    {
        Assert.True(ProjectDbProviders.TryLoad("Microsoft.Data.Sqlite", [AssemblyWithProviders], null, null, out var factory, out var error),
            error);
        Assert.NotSame(SqliteFactory.Instance, factory);

        using var connection = factory.CreateConnection()!;
        connection.ConnectionString = "Data Source=:memory:";
        connection.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT 5";
        Assert.Equal(5L, command.ExecuteScalar());
    }

    [Fact]
    public void TryLoad_LooksInAllAssemblies()
    {
        Assert.True(ProjectDbProviders.TryLoad("Npgsql", [AssemblyWithoutProviders, AssemblyWithProviders], null, null,
            out _, out var error), error);
    }

    [Fact]
    public void TryLoad_Returns_ErrorWithPackages_IfNotReferenced()
    {
        Assert.False(ProjectDbProviders.TryLoad("MySql.Data.MySqlClient", [AssemblyWithoutProviders], null, null,
            out var factory, out var error));
        Assert.Null(factory);
        Assert.Contains("reference to MySqlConnector or MySql.Data ", error, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Microsoft.Data.SqlClient")]
    [InlineData("System.Data.SqlClient")]
    [InlineData("Something")]
    public void IsKnown_IsFalse_ForOthers(string providerName)
    {
        Assert.False(ProjectDbProviders.IsKnown(providerName));
    }
}
