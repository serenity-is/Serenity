namespace Serenity.Data.Schema;

public partial class SchemaProviderIntegrationTests_SqlServer
{
    [Fact]
    public void SqlServerSchemaProvider_Reads_Composite_Keys_And_Keys_To_A_Unique_Index()
    {
        if (SqlIntegrationConnections.ShouldSkip("SqlServer"))
            return;

        var suffix = Guid.NewGuid().ToString("N")[..12];
        var (parent, child, otherSchema) = ("SIT_KP_" + suffix, "SIT_KC_" + suffix, "sit_" + suffix);
        using var connection = SqlIntegrationConnections.CreateConnection("SqlServer");
        connection.Open();
        try
        {
            SqlIntegrationConnections.ExecuteSql(connection, $"""
                CREATE TABLE dbo.{parent} (B INT NOT NULL, A INT NOT NULL, Code INT NOT NULL, CONSTRAINT PK_{suffix} PRIMARY KEY (A, B));
                CREATE UNIQUE INDEX UX_{suffix} ON dbo.{parent} (Code);
                CREATE TABLE dbo.{child} (Y INT, X INT, C INT,
                    CONSTRAINT FK1_{suffix} FOREIGN KEY (X, Y) REFERENCES dbo.{parent} (A, B),
                    CONSTRAINT FK2_{suffix} FOREIGN KEY (C) REFERENCES dbo.{parent} (Code));
                """);
            SqlIntegrationConnections.ExecuteSql(connection, $"CREATE SCHEMA {otherSchema}");
            SqlIntegrationConnections.ExecuteSql(connection,
                $"CREATE TABLE {otherSchema}.Other (Z INT NOT NULL, CONSTRAINT PK_{suffix} PRIMARY KEY (Z))");

            var provider = new SqlServerSchemaProvider();
            foreach (var schema in new[] { "dbo", null })
            {
                Assert.Equal([$"FK1_{suffix} X dbo.{parent}.A", $"FK1_{suffix} Y dbo.{parent}.B", $"FK2_{suffix} C dbo.{parent}.Code"],
                    provider.GetForeignKeys(connection, schema, child).Select(x => $"{x.FKName} {x.FKColumn} {x.PKSchema}.{x.PKTable}.{x.PKColumn}"));
                Assert.Equal(["A", "B"], provider.GetPrimaryKeyFields(connection, schema, parent));
            }
        }
        finally
        {
            SqlIntegrationConnections.ExecuteSql(connection, $"""
                DROP TABLE IF EXISTS dbo.{child};
                DROP TABLE IF EXISTS dbo.{parent};
                DROP TABLE IF EXISTS {otherSchema}.Other;
                DROP SCHEMA IF EXISTS {otherSchema};
                """);
        }
    }
}
