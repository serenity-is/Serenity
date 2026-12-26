namespace Serenity.Data.Schema;

public partial class SchemaProviderIntegrationTests_Oracle
{
    [Fact]
    public void OracleSchemaProvider_Finds_The_Key_That_A_Sequence_And_Trigger_Of_The_Migrations_Give()
    {
        if (SqlIntegrationConnections.ShouldSkip("Oracle"))
            return;

        var table = "SIT_S_" + Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
        using var connection = SqlIntegrationConnections.CreateConnection("Oracle");
        connection.Open();
        SqlIntegrationConnections.ExecuteSql(connection, $"CREATE TABLE {table} (ID NUMBER(10) NOT NULL PRIMARY KEY, NAME VARCHAR2(32))");
        try
        {
            var schema = connection.Query<string>("SELECT USER FROM DUAL").Single();
            Assert.Empty(new OracleSchemaProvider().GetIdentityFields(connection, schema, table));

            SqlIntegrationConnections.ExecuteSql(connection, $"CREATE SEQUENCE {table}_SEQ");
            SqlIntegrationConnections.ExecuteSql(connection, $"""
                CREATE OR REPLACE TRIGGER {table}_SEQ_TRG
                BEFORE INSERT ON {table}
                FOR EACH ROW
                BEGIN
                    IF :new.ID IS NULL THEN
                        SELECT {table}_SEQ.nextval INTO :new.ID FROM DUAL;
                    END IF;
                END;
                """);

            Assert.Equal(["ID"], new OracleSchemaProvider().GetIdentityFields(connection, schema, table));
            Assert.Equal(["ID"], new OracleSchemaProvider().GetIdentityFields(connection, null, table));
        }
        finally
        {
            SqlIntegrationConnections.ExecuteSql(connection, $"DROP TABLE {table} CASCADE CONSTRAINTS PURGE");
            try
            {
                SqlIntegrationConnections.ExecuteSql(connection, $"DROP SEQUENCE {table}_SEQ");
            }
            catch (System.Data.Common.DbException)
            {
                // the test failed before it was created
            }
        }
    }
}
