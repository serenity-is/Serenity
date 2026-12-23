namespace Serenity.Data;

public class BinaryCriteriaLikeEscapeTests
{
    private static (string Sql, object? Mask) Write(ISqlDialect dialect, string mask, char escape, bool upper = false)
    {
        var query = new SqlQuery().Dialect(dialect);
        BaseCriteria right = new ValueCriteria(mask);
        if (upper)
            right = new UpperFunctionCriteria(right);
        var sql = new BinaryCriteria(new Criteria("x"), CriteriaOperator.Like, right, escape).ToString(query);
        return (sql, Assert.Single(query.Params!).Value);
    }

    [Theory]
    [InlineData(typeof(OracleDialect))]
    [InlineData(typeof(FirebirdDialect))]
    public void Only_The_Escapes_Of_Wildcards_Are_Kept_Where_The_Others_Are_Errors(Type dialectType)
    {
        var dialect = (ISqlDialect)Activator.CreateInstance(dialectType)!;

        Assert.Equal(("(x LIKE @p1 ESCAPE '~')", "%a[1]~%~_~~b%"), Write(dialect, "%a~[1]~%~_~~b%", '~'));
        Assert.Equal(("(x LIKE @p1)", "%a[1]%"), Write(dialect, "%a~[1]%", '~'));
        Assert.Equal(("(x LIKE UPPER(@p1))", "%a[1]%"), Write(dialect, "%a~[1]%", '~', upper: true));
    }

    [Fact]
    public void The_Escapes_Are_Kept_As_They_Are_For_SqlServer()
    {
        Assert.Equal(("(x LIKE @p1 ESCAPE '~')", "%a~[1]%"), Write(SqlServer2012Dialect.Instance, "%a~[1]%", '~'));
    }

    [Fact]
    public void A_Backslash_Is_Escaped_In_The_Literal_Of_MySql()
    {
        Assert.Equal("(x LIKE @p1 ESCAPE '\\\\')", Write(MySqlDialect.Instance, "50\\%", '\\').Sql);
        Assert.Equal("(x LIKE @p1 ESCAPE '\\')", Write(PostgresDialect.Instance, "50\\%", '\\').Sql);
    }

    [Fact]
    public void A_Backslash_In_The_Text_Is_Not_An_Escape_Character()
    {
        Assert.Equal(("(x LIKE @p1 ESCAPE '!')", "%a\\b%"), Write(MySqlDialect.Instance, "%a\\b%", '!'));
        Assert.Equal(("(x LIKE @p1 ESCAPE '!')", "%a\\b%"), Write(PostgresDialect.Instance, "%a\\b%", '!'));
        Assert.Equal(("(x LIKE @p1)", "%a\\b%"), Write(OracleDialect.Instance, "%a\\b%", '!'));
    }
}
