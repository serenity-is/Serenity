namespace Serenity.Data;

public class SqlQuery_PageByKey_Tests
{
    private class OrdersAlias : Alias, IHaveJoins
    {
        public OrdersAlias() : base("Orders", "T0")
        {
            Joins = new Dictionary<string, Join>();
            new LeftJoin(Joins, "Customers", "c", new Criteria("c.ID") == new Criteria("T0.CustomerID"));
            new InnerJoin(Joins, "Shippers", "s", new Criteria("s.ID") == new Criteria("T0.ShipperID"));
        }

        public IDictionary<string, Join> Joins { get; }
    }

    private static SqlQuery Query(ISqlDialect? dialect = null) => new SqlQuery()
        .Dialect(dialect ?? SqlServer2012Dialect.Instance)
        .From(new OrdersAlias())
        .Select("T0.ID", "ID")
        .Select("c.Name", "CustomerName")
        .OrderBy("c.Name").OrderBy("T0.ID")
        .Take(10)
        .PageByKey("T0.ID");

    private static bool IsByKey(SqlQuery query) => query.ToString().Contains("T0.ID IN (");

    private static string Normalize(string sql) => System.Text.RegularExpressions.Regex.Replace(sql, @"\s+", " ").Trim();

    [Fact]
    public void Reads_The_Keys_First()
    {
        const string from = "FROM [Orders] T0 LEFT JOIN [Customers] c ON (c.ID = T0.CustomerID)";

        Assert.Equal($"SELECT T0.ID AS [ID], c.Name AS [CustomerName] {from} WHERE T0.ID IN (" +
            $"SELECT T0.ID {from} WHERE T0.Deleted = 0 ORDER BY c.Name, T0.ID OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY) " +
            "ORDER BY c.Name, T0.ID", Normalize(Query().Where("T0.Deleted = 0").Skip(20).ToString()));

        Assert.Contains("IN (SELECT TOP 10 T0.ID", Normalize(Query().ToString()));
    }

    [Fact]
    public void Counts_All_The_Records()
    {
        var query = Query().Where("T0.Deleted = 0");
        query.CountRecords = true;

        SqlQuery.ToString(query, SqlServer2012Dialect.Instance, out var count);

        Assert.True(IsByKey(query));
        Assert.Equal("SELECT count(*) FROM [Orders] T0 LEFT JOIN [Customers] c ON (c.ID = T0.CustomerID) WHERE T0.Deleted = 0", Normalize(count!));
    }

    [Fact]
    public void MySql_Has_The_Limit_In_A_Derived_Table()
    {
        var sql = Normalize(Query(MySqlDialect.Instance).Skip(5).ToString());

        Assert.Contains("T0.ID IN (SELECT * FROM (SELECT T0.ID FROM", sql);
        Assert.Contains("LIMIT 10 OFFSET 5) x__keys__)", sql);
    }

    [Fact]
    public void Is_Used_For_The_Databases_It_Is_Faster_In()
    {
        Assert.True(IsByKey(Query(PostgresDialect.Instance)));
        Assert.True(IsByKey(Query(SqliteDialect.Instance)));
        Assert.False(IsByKey(Query(Oracle12cDialect.Instance)));
        Assert.False(IsByKey(Query(FirebirdDialect.Instance)));
        Assert.False(IsByKey(Query(SqlServer2008Dialect.Instance).Skip(1)));
    }

    [Fact]
    public void The_First_Records_By_The_Key_Are_Read_Directly_Except_In_MySql()
    {
        static SqlQuery byId(ISqlDialect dialect) => Query(dialect).OrderByFirst("T0.ID", desc: true);

        Assert.False(IsByKey(byId(SqlServer2012Dialect.Instance)));
        Assert.False(IsByKey(byId(PostgresDialect.Instance)));
        Assert.True(IsByKey(byId(MySqlDialect.Instance)));
        Assert.True(IsByKey(byId(SqlServer2012Dialect.Instance).Skip(1)));
    }

    [Fact]
    public void Is_Not_Used_When_The_Result_Could_Be_Different()
    {
        Assert.True(IsByKey(Query()));
        Assert.False(IsByKey(Query().PageByKey(null)));
        Assert.False(IsByKey(Query().Take(0)));
        Assert.False(IsByKey(Query().Take(100000)));
        Assert.False(IsByKey(Query().Distinct(true)));
        Assert.False(IsByKey(Query().GroupBy("c.Name")));
        Assert.False(IsByKey(Query().ForJson()));
        Assert.False(IsByKey(Query().Select("COUNT(*) OVER ()", "Total")));
        Assert.False(IsByKey(Query().OrderByFirst("ROW_NUMBER() OVER(ORDER BY T0.X)")));
        Assert.False(IsByKey(Query().OrderByFirst("CustomerName")));
        Assert.False(IsByKey(Query().OrderByFirst("[CustomerName]", desc: true)));
        Assert.False(IsByKey(Query().OrderByFirst("2")));
        Assert.False(IsByKey(Query().From("Other o")));
        Assert.False(IsByKey(Query().LeftJoin("OrderDetails", new Alias("d"), new Criteria("d.OrderID") == new Criteria("T0.ID"))));
        Assert.False(IsByKey(Query().Clone()));
    }

    [Fact]
    public void Is_Used_With_The_Declared_Joins()
    {
        Assert.True(IsByKey(Query().Select("s.Name", "ShipperName")));
    }

    [Fact]
    public void Is_Not_Used_Without_Joins()
    {
        Assert.False(IsByKey(new SqlQuery().Dialect(SqlServer2012Dialect.Instance).From(new Alias("Orders", "T0"))
            .Select("T0.ID").OrderBy("T0.Name").Take(10).PageByKey("T0.ID")));
    }
}
