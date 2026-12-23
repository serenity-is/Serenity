using Microsoft.Data.Sqlite;
using System.Data.Common;

namespace Serenity.Data;

public class QueryBuildingIntegrationTests_Sqlite : QueryBuildingIntegrationTests_Base
{
    protected override string Provider => "Sqlite";

    protected override IEnumerable<ISqlDialect> Dialects => [SqliteDialect.Instance];

    protected override int LongListLength => 32300;

    private readonly string connectionString = $"Data Source=QB{Guid.NewGuid():N};Mode=Memory;Cache=Shared";

    protected override DbConnection CreateConnection() => new SqliteConnection(connectionString);
}
