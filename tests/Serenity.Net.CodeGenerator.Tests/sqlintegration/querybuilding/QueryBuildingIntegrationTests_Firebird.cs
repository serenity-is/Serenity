using System.Data.Common;

namespace Serenity.Data;

[Collection(SqlIntegrationCollections.Firebird)]
[Trait("tag", "sqldb")]
public class QueryBuildingIntegrationTests_Firebird : QueryBuildingIntegrationTests_Base
{
    protected override string Provider => "Firebird";

    protected override IEnumerable<ISqlDialect> Dialects => [FirebirdDialect.Instance];

    protected override int LongListLength => 32300;

    // a table can't be dropped while a connection in the pool has used it
    protected override DbConnection CreateConnection()
    {
        var connection = base.CreateConnection();
        connection.ConnectionString += ";Pooling=false";
        return connection;
    }
}
