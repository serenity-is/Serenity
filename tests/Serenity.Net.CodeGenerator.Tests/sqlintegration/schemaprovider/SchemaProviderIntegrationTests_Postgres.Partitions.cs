namespace Serenity.Data.Schema;

public partial class SchemaProviderIntegrationTests_Postgres
{
    [Fact]
    public void PostgresSchemaProvider_Reads_The_ForeignKeys_Of_Partitioned_Tables_Once()
    {
        if (SqlIntegrationConnections.ShouldSkip("Postgres"))
            return;

        var suffix = Guid.NewGuid().ToString("N")[..12];
        var (parent, child, plain) = ("sit_pp_" + suffix, "sit_pc_" + suffix, "sit_pl_" + suffix);
        using var connection = SqlIntegrationConnections.CreateConnection("Postgres");
        connection.Open();
        try
        {
            SqlIntegrationConnections.ExecuteSql(connection, $"""
                CREATE TABLE {parent} (id INT PRIMARY KEY) PARTITION BY RANGE (id);
                CREATE TABLE {parent}_1 PARTITION OF {parent} FOR VALUES FROM (0) TO (10);
                CREATE TABLE {parent}_2 PARTITION OF {parent} FOR VALUES FROM (10) TO (20);
                CREATE TABLE {child} (id INT, parent_id INT REFERENCES {parent} (id)) PARTITION BY RANGE (id);
                CREATE TABLE {child}_1 PARTITION OF {child} FOR VALUES FROM (0) TO (10);
                CREATE TABLE {plain} (id INT, parent_id INT REFERENCES {parent} (id));
                """);

            var provider = new PostgresSchemaProvider();
            foreach (var table in new[] { child, plain })
            {
                var key = Assert.Single(provider.GetForeignKeys(connection, "public", table));
                Assert.Equal(("parent_id", parent, "id"), (key.FKColumn, key.PKTable, key.PKColumn));
            }
        }
        finally
        {
            SqlIntegrationConnections.ExecuteSql(connection, $"DROP TABLE IF EXISTS {plain}, {child}, {parent} CASCADE");
        }
    }
}
