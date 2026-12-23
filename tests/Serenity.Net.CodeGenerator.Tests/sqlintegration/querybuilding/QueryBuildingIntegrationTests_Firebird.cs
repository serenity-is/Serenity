using FirebirdSql.Data.FirebirdClient;
using System.Data.Common;

namespace Serenity.Data;

[Collection(SqlIntegrationCollections.Firebird)]
[Trait("tag", "sqldb")]
public class QueryBuildingIntegrationTests_Firebird : QueryBuildingIntegrationTests_Base, IDisposable
{
    protected override string Provider => "Firebird";

    protected override IEnumerable<ISqlDialect> Dialects => [FirebirdDialect.Instance];

    protected override int LongListLength => 32300;

    // The garbage collector of the server keeps a table with changed records in use while anything is connected to
    // the database, so it can't be dropped then. Each test has a database of its own instead.
    private string? connectionString;

    protected override bool DropsTables => false;

    protected override DbConnection CreateConnection()
    {
        if (connectionString is null)
        {
            using var connection = base.CreateConnection();
            var builder = new FbConnectionStringBuilder(connection.ConnectionString) { Pooling = false };
            builder.Database = builder.Database[..(builder.Database.LastIndexOf('/') + 1)] + $"sit_qb_{Guid.NewGuid():N}.fdb";
            FbConnection.CreateDatabase(builder.ConnectionString);
            connectionString = builder.ConnectionString;
        }

        return new FbConnection(connectionString);
    }

    public void Dispose()
    {
        if (connectionString is not null)
            FbConnection.DropDatabase(connectionString);
        GC.SuppressFinalize(this);
    }
}
