namespace Serenity.Data;

[Trait("tag", "sqldb")]
public class QueryBuildingIntegrationTests_SqlServer : QueryBuildingIntegrationTests_Base
{
    protected override string Provider => "SqlServer";

    protected override IEnumerable<ISqlDialect> Dialects => [SqlServer2005Dialect.Instance, SqlServer2008Dialect.Instance, SqlServer2012Dialect.Instance];

    protected override int LongListLength => 3000;

    protected override string DateTimeType => "DATETIME2";

    protected override IEnumerable<string> BooleanTypes => ["BIT"];
}
