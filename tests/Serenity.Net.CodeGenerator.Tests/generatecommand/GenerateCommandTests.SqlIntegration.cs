using Serenity.Data.Schema;
using System.Data.Common;
using System.Runtime.Loader;

namespace Serenity.CodeGenerator;

public partial class GenerateCommandTests
{
    /// <summary>
    /// Generates code for a table of a real server, with the provider that is loaded from the output or the packages of
    /// this project. See <see cref="SqlIntegrationConnections"/> for the connections.
    /// </summary>
    [Theory]
    [Trait("tag", "sqldb")]
    [InlineData("Postgres", "Npgsql", false)]
    [InlineData("Postgres", "Npgsql", true)]
    [InlineData("MySql", "MySql.Data.MySqlClient", false)]
    [InlineData("MySql", "MySql.Data.MySqlClient", true)]
    [InlineData("MySql", "MySqlConnector", true)]
    [InlineData("Oracle", "Oracle.ManagedDataAccess.Client", false)]
    [InlineData("Oracle", "Oracle.ManagedDataAccess.Client", true)]
    [InlineData("Firebird", "FirebirdSql.Data.FirebirdClient", false)]
    [InlineData("Firebird", "FirebirdSql.Data.FirebirdClient", true)]
    public void Generate_WithProviderOfProject(string server, string providerName, bool fromPackages)
    {
        if (SqlIntegrationConnections.ShouldSkip(server))
            return;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var table = "sit_gen_" + suffix;
        var database = "serenity_gen_it_" + suffix;
        var createdDatabase = false;
        var createdTable = false;

        using var connection = SqlIntegrationConnections.CreateConnection(server);
        var connectionString = new DbConnectionStringBuilder { ConnectionString = connection.ConnectionString };
        // the pool of a provider that the project loads isn't cleared here, and Firebird doesn't drop a database in use
        if (server == "Firebird")
            connectionString["Pooling"] = false;
        connection.Open();
        try
        {
            if (server == "MySql")
            {
                SqlIntegrationConnections.ExecuteSql(connection, "CREATE DATABASE " + database);
                createdDatabase = true;
                connection.ChangeDatabase(database);
                connectionString["Database"] = database;
            }

            SqlIntegrationConnections.ExecuteSql(connection, $"""
                CREATE TABLE {table} (
                    id INTEGER NOT NULL PRIMARY KEY,
                    customer_name VARCHAR(32) NOT NULL
                )
                """);
            createdTable = true;

            var tableName = SchemaHelper.GetSchemaProvider(server).GetTableNames(connection)
                .Single(x => string.Equals(x.Table, table, StringComparison.OrdinalIgnoreCase)).Tablename;

            var fileSystem = new MockFileSystem();
            var config = new GeneratorConfig { RootNamespace = "My", EndOfLine = "lf" };
            config.Connections!.Add(new GeneratorConfig.Connection
            {
                Key = DefaultConnectionAttribute.Key,
                ConnectionString = connectionString.ConnectionString,
                ProviderName = providerName
            });
            AddConfig(fileSystem, config);
            var console = new MockGeneratorConsole();
            var command = CreateCommand(fileSystem, console,
                ["--cnk", DefaultConnectionAttribute.Key, "--tbl", tableName, "--mod", "Some",
                 "--cls", "SitGen", "--pms", "Test:Permission", "--wtg", "R"],
                assemblyList: fromPackages ? null : [typeof(GenerateCommandTests).Assembly.Location],
                restoredAssetsFile: fromPackages ? ProjectPackagesTests.AssetsFile : null);

            Assert.Equal(ExitCodes.Success, command.Run());

            Assert.True(DbProviderFactories.TryGetFactory(providerName, out var factory));
            Assert.IsType<ProjectLoadContext>(AssemblyLoadContext.GetLoadContext(factory.GetType().Assembly));

            var row = fileSystem.ReadAllText(projectDir + "/Modules/Some/SitGen/SitGenRow.cs");
            Assert.Contains("Field Id", row, StringComparison.Ordinal);
            Assert.Contains("StringField CustomerName", row, StringComparison.Ordinal);
        }
        finally
        {
            DbProviderFactories.UnregisterFactory(providerName);
            if (createdTable)
                SqlIntegrationConnections.ExecuteSql(connection, "DROP TABLE " + table);
            if (createdDatabase)
                SqlIntegrationConnections.ExecuteSql(connection, "DROP DATABASE " + database);
        }
    }
}
