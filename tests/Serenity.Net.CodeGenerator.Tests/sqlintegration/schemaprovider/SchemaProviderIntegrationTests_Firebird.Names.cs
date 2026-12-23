namespace Serenity.Data.Schema;

public partial class SchemaProviderIntegrationTests_Firebird
{
    [Fact]
    public void FirebirdSchemaProvider_Is_Not_Confused_By_Other_Names_And_Character_Sets()
    {
        if (SqlIntegrationConnections.ShouldSkip("Firebird"))
            return;

        var table = "SIT_N_" + Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
        var longTable = table + "_" + new string('L', 45);
        var created = new List<string>();
        using var connection = SqlIntegrationConnections.CreateConnection("Firebird");
        connection.Open();
        void create(string kind, string name, string rest = "")
        {
            SqlIntegrationConnections.ExecuteSql(connection, $"CREATE {kind} {name} {rest}");
            created.Add($"{kind} {name}");
        }

        try
        {
            create("TABLE", table, """
                (ID INTEGER NOT NULL, KEY2 INTEGER NOT NULL, U CHAR(16) CHARACTER SET OCTETS, C16 CHAR(16) CHARACTER SET ASCII,
                C4 CHAR(4) CHARACTER SET UTF8, PRIMARY KEY (ID, KEY2))
                """);
            create("TABLE", longTable, "(ID INTEGER)");
            create("GENERATOR", $"GEN_{table}_ARCHIVE_ID");

            var provider = new FirebirdSchemaProvider();
            Assert.Empty(provider.GetIdentityFields(connection, null, table));

            create("GENERATOR", $"GEN_{table}_ID");
            Assert.Equal(["ID"], provider.GetIdentityFields(connection, null, table));
            Assert.Equal(["ID", "KEY2"], provider.GetPrimaryKeyFields(connection, null, table));
            Assert.Equal(["integer", "integer", "guid", "char", "char"],
                provider.GetFieldInfos(connection, null, table).Select(x => x.DataType));
        }
        finally
        {
            created.Reverse();
            foreach (var item in created)
                SqlIntegrationConnections.ExecuteSql(connection, "DROP " + item);
        }
    }

    [Fact]
    public void FirebirdDialect_Quotes_All_The_Words_That_Are_Refused()
    {
        if (SqlIntegrationConnections.ShouldSkip("Firebird"))
            return;

        using var connection = SqlIntegrationConnections.CreateConnection("Firebird");
        connection.Open();
        var refused = new List<string>();
        foreach (var word in new[] { "ROW", "OFFSET", "OVER", "RETURN", "SCROLL", "BOOLEAN", "TRUE", "FALSE",
            "UNKNOWN", "CORR", "COVAR_POP", "COVAR_SAMP", "DETERMINISTIC", "REGR_AVGX", "REGR_COUNT", "REGR_R2", "STDDEV_POP",
            "STDDEV_SAMP", "VAR_POP", "VAR_SAMP" })
        {
            try
            {
                using var command = connection.CreateCommand();
                command.CommandText = $"SELECT X.{FirebirdDialect.Instance.QuoteIdentifier(word)} FROM (SELECT 1 AS {FirebirdDialect.Instance.QuoteIdentifier(word)} FROM RDB$DATABASE) X";
                command.ExecuteScalar();
            }
            catch (FirebirdSql.Data.FirebirdClient.FbException)
            {
                refused.Add(word);
            }
        }

        Assert.Empty(refused);
    }
}
