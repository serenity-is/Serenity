using System.Collections.Concurrent;
using System.Data.Common;
using System.Threading;
using FirebirdSql.Data.FirebirdClient;
using Microsoft.Data.SqlClient;

namespace Serenity.Testing;

/// <summary>
/// Gives each test class a database of its own on SQL Server and Firebird, and drops them when the tests end. On these,
/// reading or changing the schema of a database can deadlock with tables that are created or dropped in it meanwhile, by
/// another test class or test project.
/// </summary>
internal static class SqlTestDatabases
{
    private static readonly string prefix = $"SqlIntegrationTests_{Guid.NewGuid().ToString("N")[..12]}_";
    private static readonly ConcurrentDictionary<(string Provider, string TestClass), Lazy<string>> databases = new();
    private static readonly Lazy<bool> dropAtExit = new(() =>
    {
        AppDomain.CurrentDomain.ProcessExit += (_, _) => DropAll();
        return true;
    });
    private static int lastNumber;

    /// <summary>Returns the connection string for the database of the running test class, which is created if needed.</summary>
    /// <param name="provider">The provider name. The connection string of others than SQL Server and Firebird stays the same.</param>
    /// <param name="serverConnectionString">The connection string for the database that is always there.</param>
    public static string GetConnectionString(string provider, string serverConnectionString)
    {
        if (provider is not ("SqlServer" or "Firebird"))
            return serverConnectionString;

        var testClass = TestContext.Current.TestClass?.TestClassName ?? "";
        return databases.GetOrAdd((provider, testClass), _ => new(() => Create(provider, serverConnectionString))).Value;
    }

    private static string Create(string provider, string serverConnectionString)
    {
        _ = dropAtExit.Value;
        var database = prefix + Interlocked.Increment(ref lastNumber);
        return provider == "SqlServer" ? CreateSqlServer(serverConnectionString, database) : CreateFirebird(serverConnectionString, database);
    }

    private static string CreateSqlServer(string serverConnectionString, string database)
    {
        using var connection = new SqlConnection(serverConnectionString);
        connection.Open();

        for (var attempt = 1; ; attempt++)
        {
            try
            {
                SqlIntegrationConnections.ExecuteSql(connection, $"CREATE DATABASE [{database}]");
                return new SqlConnectionStringBuilder(serverConnectionString) { InitialCatalog = database }.ConnectionString;
            }
            // error 1807: another test creates a database at the same time, which locks the model database
            catch (DbException ex) when (attempt < 50 && ex.Message.Contains("'model'", StringComparison.Ordinal))
            {
                Thread.Sleep(100);
            }
        }
    }

    private static string CreateFirebird(string serverConnectionString, string database)
    {
        var builder = new FbConnectionStringBuilder(serverConnectionString);
        builder.Database = builder.Database[..(builder.Database.LastIndexOf('/') + 1)] + database + ".fdb";
        FbConnection.CreateDatabase(builder.ConnectionString);
        return builder.ConnectionString;
    }

    private static void DropAll()
    {
        SqlConnection.ClearAllPools();
        FbConnection.ClearAllPools();
        foreach (var ((provider, testClass), connectionString) in databases)
        {
            try
            {
                if (provider == "SqlServer")
                    DropSqlServer(connectionString.Value);
                else
                    FbConnection.DropDatabase(connectionString.Value);
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"Could not drop the {provider} database of {testClass}: {ex.Message}");
            }
        }
    }

    private static void DropSqlServer(string connectionString)
    {
        var builder = new SqlConnectionStringBuilder(connectionString);
        var database = builder.InitialCatalog;
        builder.InitialCatalog = "master";
        using var connection = new SqlConnection(builder.ConnectionString);
        connection.Open();
        SqlIntegrationConnections.ExecuteSql(connection,
            $"ALTER DATABASE [{database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{database}]");
    }
}
