namespace Serenity.Data;

public class SqlQuery_SkipTake_Tests
{
    [Fact]
    public void Skip_Negative_ThrowsArgumentOutOfRangeException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new SqlQuery().Skip(-1));
    }

    [Fact]
    public void Take_Negative_ThrowsArgumentOutOfRangeException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new SqlQuery().Take(-1));
    }

    [Fact]
    public void SkipThrowsExceptionIfNoOrderByForSql2000Dialect()
    {
        var query = new SqlQuery()
            .Dialect(SqlServer2000Dialect.Instance)
            .Select("c")
            .From("t")
            .Skip(10);

        Assert.Throws<InvalidOperationException>(delegate
        {
            query.ToString();
        });
    }

    [Fact]
    public void SkipUsesWorkAroundWithOneOrderByForSql2000Dialect()
    {
        var query = new SqlQuery()
            .Dialect(SqlServer2000Dialect.Instance)
            .Select("c")
            .From("t")
            .OrderBy("x")
            .Skip(10);

        Assert.Equal(
            Normalize.Sql(
                "DECLARE @Value0 SQL_VARIANT;" +
                "SELECT TOP 10 @Value0 = x FROM [t] ORDER BY x;" +
                "SELECT c FROM [t] WHERE ((((x IS NOT NULL AND @Value0 IS NULL) OR (x > @Value0)))) ORDER BY x"),
            Normalize.Sql(
                query.ToString()));
    }

    [Fact]
    public void SkipUsesWorkAroundWithTwoOrderByForSql2000Dialect()
    {
        var query = new SqlQuery()
            .Dialect(SqlServer2000Dialect.Instance)
            .Select("c")
            .From("t")
            .Where("c > 2")
            .OrderBy("x")
            .OrderBy("y")

            .Skip(100)
            .Take(50);

        Assert.Equal(
            Normalize.Sql(
                "DECLARE @Value0 SQL_VARIANT;" +
                "DECLARE @Value1 SQL_VARIANT;" +
                "SELECT TOP 100 @Value0 = x,@Value1 = y FROM [t] WHERE c > 2 ORDER BY x, y;" +
                "SELECT TOP 50 c FROM [t] WHERE c > 2 AND " +
                    "((((x IS NOT NULL AND @Value0 IS NULL) OR (x > @Value0))) " +
                        "OR (((x IS NULL AND @Value0 IS NULL) OR (x = @Value0)) " +
                        "AND ((y IS NOT NULL AND @Value1 IS NULL) OR (y > @Value1)))) ORDER BY x, y"),
            Normalize.Sql(
                query.ToString()));
    }

    [Fact]
    public void SkipThrowsExceptionIfNoOrderByForSql2005Dialect()
    {
        var query = new SqlQuery()
            .Dialect(SqlServer2005Dialect.Instance)
            .Select("c")
            .From("t")
            .Skip(10);

        var ex = Assert.Throws<InvalidOperationException>(() => query.ToString());
        Assert.Contains("ordered by unique fields", ex.Message);
    }

    [Fact]
    public void SkipThrowsExceptionIfNoOrderByForSql2012Dialect()
    {
        var query = new SqlQuery()
            .Dialect(SqlServer2012Dialect.Instance)
            .Select("c")
            .From("t")
            .Skip(10);

        var ex = Assert.Throws<InvalidOperationException>(() => query.ToString());
        Assert.Contains("ordered by unique fields", ex.Message);
    }

    [Fact]
    public void SkipTakeUsesCorrectSyntaxForSql2012Dialect()
    {
        var query = new SqlQuery()
            .Dialect(SqlServer2012Dialect.Instance)
            .Select("c")
            .From("t")
            .OrderBy("x")
            .Skip(10)
            .Take(20);

        Assert.Equal(
            Normalize.Sql(
                "SELECT c FROM [t] ORDER BY x OFFSET 10 ROWS FETCH NEXT 20 ROWS ONLY"),
            Normalize.Sql(
                query.ToString()));
    }

    [Fact]
    public void SkipUsesRowNumberForSql2005Dialect()
    {
        var query = new SqlQuery()
            .Dialect(SqlServer2005Dialect.Instance)
            .Select("c")
            .From("t")
            .OrderBy("x")
            .Skip(10)
            .Take(20);

        Assert.Equal(
            Normalize.Sql(
                "SELECT * FROM (\n" +
                    "SELECT TOP 30 c, ROW_NUMBER() OVER (ORDER BY x) AS x__num__ FROM [t] ORDER BY x) x__results__ " +
                "WHERE x__num__ > 10"),
            Normalize.Sql(
                query.ToString()));
    }

    [Fact]
    public void TakeUsesCorrectSyntaxForSqliteDialect()
    {
        var query = new SqlQuery()
            .Dialect(SqliteDialect.Instance)
            .Select("c")
            .From("t")
            .Take(10);

        Assert.Equal(
            Normalize.Sql(
                "SELECT c FROM [t] LIMIT 10"),
            Normalize.Sql(
                query.ToString()));

    }

    [Fact]
    public void SkipTakeUsesCorrectSyntaxForOracleDialect()
    {
        var query = new SqlQuery()
            .Dialect(OracleDialect.Instance)
            .Select("c")
            .From("t")
            .Take(20)
            .Skip(50);

        Assert.Equal(
            Normalize.Sql(
                "SELECT * FROM ( SELECT c, ROWNUM AS x__rownum__ FROM [t]) WHERE x__rownum__ > 50 AND ROWNUM <= 20"),
            Normalize.Sql(
                query.ToString()));
    }

    [Fact]
    public void SkipTakeWithOrderByUsesCorrectSyntaxForOracleDialect()
    {
        var query = new SqlQuery()
            .Dialect(OracleDialect.Instance)
            .Select("c")
            .From("t")
            .OrderBy("x")
            .Take(20)
            .Skip(50);

        Assert.Equal(
            Normalize.Sql(
                "SELECT * FROM ( SELECT c, ROW_NUMBER() OVER (ORDER BY x) AS x__rownum__ FROM [t] ORDER BY x) WHERE x__rownum__ > 50 AND ROWNUM <= 20"),
            Normalize.Sql(
                query.ToString()));
    }

    [Fact]
    public void TakeUsesCorrectSyntaxForOracleDialect()
    {
        var query = new SqlQuery()
            .Dialect(OracleDialect.Instance)
            .Select("c")
            .From("t")
            .Take(10);

        Assert.Equal(
            Normalize.Sql(
                "SELECT * FROM ( SELECT c FROM [t]) WHERE ROWNUM <= 10"),
            Normalize.Sql(
                query.ToString()));
    }

    [Fact]
    public void WithoutTakeUsesCorrectSyntaxForOracleDialect()
    {
        var query = new SqlQuery()
            .Dialect(OracleDialect.Instance)
            .Select("c")
            .From("t");

        Assert.Equal(
            Normalize.Sql(
                "SELECT c FROM [t]"),
            Normalize.Sql(
                query.ToString()));
    }

    private static SqlQuery DistinctQuery(ISqlDialect dialect) => new SqlQuery()
        .Dialect(dialect)
        .Distinct(true)
        .Select("c")
        .From("t")
        .OrderBy("c");

    [Fact]
    public void Distinct_Rows_Are_Numbered_Outside_For_SqlServer2005()
    {
        Assert.Equal(Normalize.Sql("SELECT * FROM ( SELECT x__distinct__.*, ROW_NUMBER() OVER (ORDER BY x__distinct__.c) AS x__num__ " +
                "FROM ( SELECT DISTINCT TOP 30 c FROM [t] ORDER BY c) x__distinct__) x__results__ WHERE x__num__ > 10 ORDER BY x__num__"),
            Normalize.Sql(DistinctQuery(SqlServer2005Dialect.Instance).Skip(10).Take(20).ToString()));
    }

    [Fact]
    public void Distinct_Rows_Are_Numbered_Outside_For_Oracle()
    {
        Assert.Equal(Normalize.Sql("SELECT * FROM ( SELECT x__distinct__.*, ROWNUM AS x__rownum__ " +
                "FROM ( SELECT DISTINCT c FROM [t] ORDER BY c) x__distinct__) WHERE x__rownum__ > 10 AND ROWNUM <= 20"),
            Normalize.Sql(DistinctQuery(OracleDialect.Instance).Skip(10).Take(20).ToString()));
    }

    [Fact]
    public void Distinct_Is_After_First_And_Skip_For_Firebird()
    {
        Assert.Equal(Normalize.Sql("SELECT FIRST 20 SKIP 10 DISTINCT c FROM t ORDER BY c").Replace("[t]", "t"),
            Normalize.Sql(DistinctQuery(FirebirdDialect.Instance).Skip(10).Take(20).ToString()).Replace("[t]", "t"));
    }

    [Fact]
    public void Oracle_Uses_Offset_When_The_Version_Has_It()
    {
        var query = DistinctQuery(((ISqlDialect)OracleDialect.Instance).WithServerVersion(new Version(19, 0))).Skip(10).Take(20);

        Assert.Equal(Normalize.Sql("SELECT DISTINCT c FROM [t] ORDER BY c OFFSET 10 ROWS FETCH NEXT 20 ROWS ONLY"),
            Normalize.Sql(query.ToString()));
        Assert.False(OracleDialect.Instance.CanUseOffsetFetch);
    }

    [Fact]
    public void Skip_Without_Take_Orders_By_The_Row_Number_For_SqlServer2005()
    {
        var query = new SqlQuery().Dialect(SqlServer2005Dialect.Instance).Select("c").From("t").OrderBy("x").Skip(10);

        Assert.Equal(Normalize.Sql("SELECT * FROM ( SELECT c, ROW_NUMBER() OVER (ORDER BY x) AS x__num__ FROM [t]) " +
            "x__results__ WHERE x__num__ > 10 ORDER BY x__num__"), Normalize.Sql(query.ToString()));
    }

    [Theory]
    [InlineData("T0.[Code]", null, "T0.[Code] DESC", "x__distinct__.[Code] DESC")]
    [InlineData("T0.Code", "Alias", "alias", "x__distinct__.[Alias]")]
    [InlineData("T0.Code + 1", null, "T0.Code + 1", "x__distinct__.x__c0__")]
    [InlineData("T0.Code", null, "T0.Other", "(SELECT 0)")]
    public void Distinct_Rows_Are_Numbered_By_The_Order_Of_The_Query(string column, string? name, string orderBy, string expected)
    {
        var query = new SqlQuery().Dialect(SqlServer2008Dialect.Instance).From("t", Alias.T0).Distinct(true).OrderBy(orderBy).Skip(10);
        query = name is null ? query.Select(column) : query.Select(column, name);

        Assert.Contains($"ROW_NUMBER() OVER (ORDER BY {expected}) AS x__num__", query.ToString());
    }

    [Theory]
    [InlineData("T0.[Id]", null, "SELECT [Id] FROM", "T0.[Id],")]
    [InlineData("Id", "Key", "SELECT [Key] FROM", "Id AS [Key],")]
    [InlineData("Id * 2", null, "SELECT x__c0__ FROM", "Id * 2 AS x__c0__,")]
    [InlineData("T0.*", null, "SELECT * FROM", "T0.*,")]
    public void A_Paged_Subquery_Does_Not_Return_The_Row_Number(string column, string? name, string outer, string inner)
    {
        foreach (var dialect in new ISqlDialect[] { SqlServer2008Dialect.Instance, OracleDialect.Instance })
        {
            var query = new SqlQuery().Dialect(dialect);
            var sub = query.SubQuery().From("t", Alias.T0).OrderBy("Id").Skip(2).Take(5);
            sub = name is null ? sub.Select(column) : sub.Select(column, name);
            var sql = Normalize.Sql(sub.ToString());

            if (dialect is OracleDialect)
            {
                outer = outer.Replace("[Key]", "\"KEY\"");
                inner = inner.Replace("[Key]", "\"KEY\"");
            }

            Assert.StartsWith(Normalize.Sql("(" + outer), sql);
            Assert.Contains(inner, sql);
        }
    }
}
