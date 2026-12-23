namespace Serenity.Data;

[Trait("tag", "sqldb")]
public class QueryBuildingIntegrationTests_Postgres : QueryBuildingIntegrationTests_Base
{
    protected override string Provider => "Postgres";

    protected override IEnumerable<ISqlDialect> Dialects => [PostgresDialect.Instance];

    protected override int LongListLength => 65100;

    protected override IEnumerable<string> BooleanTypes => ["BOOLEAN", "SMALLINT"];
}
