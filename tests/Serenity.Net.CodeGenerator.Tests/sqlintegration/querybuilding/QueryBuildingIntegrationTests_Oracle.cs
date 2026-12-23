namespace Serenity.Data;

[Trait("tag", "sqldb")]
public class QueryBuildingIntegrationTests_Oracle : QueryBuildingIntegrationTests_Base
{
    protected override string Provider => "Oracle";

    protected override IEnumerable<ISqlDialect> Dialects => [OracleDialect.Instance, Oracle12cDialect.Instance,
        ((ISqlDialect)OracleDialect.Instance).WithServerVersion(new Version(21, 0))];

    protected override int LongListLength => 3000;

    protected override IEnumerable<string> BooleanTypes => ["NUMBER(1)"];

    [Fact]
    public void Take_In_A_Subquery()
    {
        Using((table, connection) =>
        {
            var query = Query(table, connection);
            query.Where(new Criteria("ID").In(query.SubQuery().From(table).Select("ID").OrderBy("ID", desc: true).Take(2)));
            Assert.Equal("29,30", Run(query, connection).Values);
        });
    }
}
