namespace Serenity.Data;

[Trait("tag", "sqldb")]
public class QueryBuildingIntegrationTests_MySql : QueryBuildingIntegrationTests_Base
{
    protected override string Provider => "MySql";

    protected override IEnumerable<ISqlDialect> Dialects => [MySqlDialect.Instance];

    protected override int LongListLength => 65100;
}
