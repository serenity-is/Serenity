namespace Serenity.Data;

public class DialectQuoteEscapingTests
{
    [Fact]
    public void QuoteIdentifier_Escapes_Closing_Delimiter()
    {
        Assert.Equal("[a]]b]", SqlServer2000Dialect.Instance.QuoteIdentifier("a]b"));
        Assert.Equal("\"a]b\"", SqliteDialect.Instance.QuoteIdentifier("a]b"));
        Assert.Equal("`a``b`", MySqlDialect.Instance.QuoteIdentifier("a`b"));
    }

    [Fact]
    public void QuoteIdentifier_Escapes_Double_Quote()
    {
        Assert.Equal("\"a\"\"b\"", PostgresDialect.Instance.QuoteIdentifier("a\"b"));
        Assert.Equal("\"a\"\"b\"", FirebirdDialect.Instance.QuoteIdentifier("a\"b"));
        Assert.Equal("\"A\"\"B\"", OracleDialect.Instance.QuoteIdentifier("a\"b"));
    }

    [Fact]
    public void QuoteIdentifier_Does_Not_Treat_Single_Quote_As_Already_Quoted()
    {
        Assert.Equal("[]]]", SqlServer2000Dialect.Instance.QuoteIdentifier("]"));
        Assert.Equal("\"]\"", SqliteDialect.Instance.QuoteIdentifier("]"));
        Assert.Equal("````", MySqlDialect.Instance.QuoteIdentifier("`"));
        Assert.Equal("\"\"\"\"", PostgresDialect.Instance.QuoteIdentifier("\""));
        Assert.Equal("\"\"\"\"", FirebirdDialect.Instance.QuoteIdentifier("\""));
        Assert.Equal("\"\"\"\"", OracleDialect.Instance.QuoteIdentifier("\""));
    }

    [Theory]
    [InlineData("a'b", "'a''b'")]
    [InlineData("a\\b", "'a\\\\b'")]
    [InlineData("\\", "'\\\\'")]
    [InlineData("\\' OR 1=1 -- ", "'\\\\'' OR 1=1 -- '")]
    [InlineData("", "''")]
    public void MySql_QuoteUnicodeString_Escapes_Backslashes_And_Quotes(string value, string expected)
    {
        // MySQL reads \' as a quote in the string, so escaping only the quotes would let the value end the string
        Assert.Equal(expected, MySqlDialect.Instance.QuoteUnicodeString(value));
    }

    [Fact]
    public void Other_Dialects_Keep_Backslashes()
    {
        Assert.Equal("N'a\\''b'", SqlServer2012Dialect.Instance.QuoteUnicodeString("a\\'b"));
        Assert.Equal("'a\\''b'", PostgresDialect.Instance.QuoteUnicodeString("a\\'b"));
        Assert.Equal("'a\\''b'", SqliteDialect.Instance.QuoteUnicodeString("a\\'b"));
    }
}
