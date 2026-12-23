namespace Serenity.Data;

public class SqlTextCharacterTests
{
    public static readonly TheoryData<string, bool> Texts = new()
    {
        { "", true },
        { "abc 'x' \"y\" 1-2", true },
        { "\u015eaban \u00d6zg\u00fcr \u20ac \u2026", true },
        { "\u65e5\u672c\u8a9e \ud83d\ude00", true },
        { "a\u2019b", false },
        { "a\u02bcb", false },
        { "a\uff07b", false },
        { "a\u201cb", false },
        { "a\u00a5b", false },
        { "a\u2216b", false },
        { "a\ud83d", false }
    };

    [Theory, MemberData(nameof(Texts))]
    public void IsPlainText_Knows_The_Characters_That_Stay_As_They_Are(string text, bool expected)
    {
        Assert.Equal(expected, SqlSyntax.IsPlainText(text));
    }

    [Fact]
    public void QuoteUnicodeString_Writes_Other_Characters_By_Their_Codes()
    {
        Assert.Equal("_utf8mb4 X'61E28099'", MySqlDialect.Instance.QuoteUnicodeString("a\u2019"));
        Assert.Equal("_UTF8 X'61E28099'", FirebirdDialect.Instance.QuoteUnicodeString("a\u2019"));
        Assert.Matches("^UNISTR\\('.*2019'\\)$", OracleDialect.Instance.QuoteUnicodeString("a\u2019"));
        Assert.DoesNotContain("\u2019", OracleDialect.Instance.QuoteUnicodeString("a\u2019"));

        // the connections of these are always Unicode
        Assert.Equal("N'a\u2019'", SqlServer2012Dialect.Instance.QuoteUnicodeString("a\u2019"));
        Assert.Equal("'a\u2019'", PostgresDialect.Instance.QuoteUnicodeString("a\u2019"));
    }

    private static readonly object[] LongList = [.. Enumerable.Range(1, 1100).Select(x => (object)("t" + x))];

    [Theory]
    [InlineData(typeof(OracleDialect))]
    [InlineData(typeof(FirebirdDialect))]
    [InlineData(typeof(MySqlDialect))]
    public void A_Long_List_Has_No_Other_Characters_In_The_Sql(Type dialectType)
    {
        var query = new SqlQuery().Dialect((ISqlDialect)Activator.CreateInstance(dialectType)!);
        for (var i = 0; i < 40000; i++)
            query.AddParam("@existing" + i, i);

        var sql = new ValueCriteria((object[])[.. LongList, "a\u2019b"]).ToString(query);

        Assert.DoesNotContain("\u2019", sql);
        Assert.Contains(query.Params!, x => Equals(x.Value, "a\u2019b"));
    }

    [Fact]
    public void A_Constant_Is_A_Parameter_When_Its_Literal_Depends_On_The_Dialect()
    {
        var query = new SqlQuery();
        Assert.StartsWith("@p", new ConstantCriteria("a\\b").ToString(query));
        Assert.Equal("a\\b", Assert.Single(query.Params!).Value);

        query = new SqlQuery().Dialect(MySqlDialect.Instance);
        Assert.Equal("'a\\\\b'", new ConstantCriteria("a\\b").ToString(query));
    }

    [Fact]
    public void An_Escape_Character_Is_A_Parameter_When_Its_Literal_Depends_On_The_Dialect()
    {
        var query = new SqlQuery();
        var criteria = new BinaryCriteria(new Criteria("x"), CriteriaOperator.Like, new ValueCriteria("50\\%"), '\\');
        Assert.Equal("(x LIKE @p1 ESCAPE @p2)", criteria.ToString(query));
        Assert.Equal("\\", query.Params!["@p2"]);

        Assert.Equal("(x LIKE @p1 ESCAPE '\\')", criteria.ToString(new SqlQuery().Dialect(PostgresDialect.Instance)));
    }

    [Theory]
    [InlineData('\u2019')]
    [InlineData('\n')]
    [InlineData('\u00e9')]
    public void An_Escape_Character_Must_Be_Ascii(char escape)
    {
        Assert.Throws<ArgumentException>(() => new BinaryCriteria(new Criteria("x"), CriteriaOperator.Like, new ValueCriteria("a"), escape));
    }

    [Fact]
    public void A_Name_Is_Only_Quoted_When_The_Quotes_Inside_It_Are_Doubled()
    {
        Assert.Equal("[[a]] b]]]", SqlServer2012Dialect.Instance.QuoteIdentifier("[a] b]"));
        Assert.Equal("[a]]b]", SqlServer2012Dialect.Instance.QuoteIdentifier("[a]]b]"));
        Assert.Equal("[dbo].[Orders]", SqlServer2012Dialect.Instance.QuoteIdentifier("[dbo].[Orders]"));
        Assert.Equal("```a`` b```", MySqlDialect.Instance.QuoteIdentifier("`a` b`"));
        Assert.Equal("\"\"\"a\"\" b\"\"\"", PostgresDialect.Instance.QuoteIdentifier("\"a\" b\""));
        Assert.Equal("[a]]b]", SqlSyntax.AutoBracket("a]b", SqlServer2012Dialect.Instance));
        Assert.False(SqlSyntax.IsQuoted("[a] b]"));
    }
}
