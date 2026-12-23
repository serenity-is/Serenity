namespace Serenity.Data.Schema;

public partial class SchemaProviderIntegrationTests_Sqlite
{
    [Fact]
    public void SqliteSchemaProvider_Reads_Sizes_Generated_Columns_And_Keys_Without_A_Column()
    {
        using var connection = SqlIntegrationConnections.CreateConnection("Sqlite");
        connection.Open();
        SqlIntegrationConnections.ExecuteSql(connection, """
            CREATE TABLE Parent (B INTEGER, A INTEGER, PRIMARY KEY (A, B));
            CREATE TABLE Single (Id INTEGER PRIMARY KEY);
            CREATE TABLE Child (Name VARCHAR(50), Price DECIMAL(10, 2), Code INT(11), Total AS (Price * 2), Y INTEGER, X INTEGER,
                SingleId INTEGER REFERENCES Single, MissingId INTEGER REFERENCES Missing,
                FOREIGN KEY (X, Y) REFERENCES Parent);
            """);

        var provider = new SqliteSchemaProvider();
        var fields = provider.GetFieldInfos(connection, null, "Child").ToList();
        Assert.Equal(["Name", "Price", "Code", "Total", "Y", "X", "SingleId", "MissingId"], fields.Select(x => x.FieldName));
        Assert.Equal([(50, 0), (10, 2), (0, 0)], fields.Take(3).Select(x => (x.Size, x.Scale)));

        Assert.Equal(["SingleId Single.Id", "X Parent.A", "Y Parent.B"],
            provider.GetForeignKeys(connection, null, "Child").Select(x => $"{x.FKColumn} {x.PKTable}.{x.PKColumn}").Order(StringComparer.Ordinal));
    }
}
