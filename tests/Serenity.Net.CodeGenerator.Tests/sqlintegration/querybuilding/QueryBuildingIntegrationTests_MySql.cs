namespace Serenity.Data;

[Trait("tag", "sqldb")]
public class QueryBuildingIntegrationTests_MySql : QueryBuildingIntegrationTests_Base
{
    protected override string Provider => "MySql";

    protected override IEnumerable<ISqlDialect> Dialects => [MySqlDialect.Instance];

    protected override int LongListLength => 65100;

    protected override string DateTimeType => "DATETIME(6)";

    protected override IEnumerable<string> BooleanTypes => ["TINYINT(1)", "BIT(1)"];
}
