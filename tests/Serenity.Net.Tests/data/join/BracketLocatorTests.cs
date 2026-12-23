namespace Serenity.Data;

public class BracketLocatorTests
{
    [Fact]
    public void ReplaceBracketContents_Null_Returns_Null()
    {
        Assert.Null(BracketLocator.ReplaceBracketContents(null, '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Empty_Returns_Empty()
    {
        Assert.Equal("", BracketLocator.ReplaceBracketContents("", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Without_Brackets_Is_Unchanged()
    {
        Assert.Equal("a + b = c",
            BracketLocator.ReplaceBracketContents("a + b = c", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Replaces_Simple_Bracket()
    {
        Assert.Equal("[ABC]",
            BracketLocator.ReplaceBracketContents("[abc]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Replaces_All_Brackets()
    {
        Assert.Equal("a.[X] + b.[Y]",
            BracketLocator.ReplaceBracketContents("a.[x] + b.[y]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Empty_Brackets_Are_Unchanged()
    {
        Assert.Equal("[]",
            BracketLocator.ReplaceBracketContents("[]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_With_Invalid_Char_After_Start_Is_Unchanged()
    {
        Assert.Equal("x [a b]",
            BracketLocator.ReplaceBracketContents("x [a b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_With_Quote_Inside_Is_Unchanged()
    {
        Assert.Equal("[a'b]",
            BracketLocator.ReplaceBracketContents("[a'b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Ignores_Brackets_In_Quotes()
    {
        Assert.Equal("x = 'a [b] c'",
            BracketLocator.ReplaceBracketContents("x = 'a [b] c'", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Allows_ValidChar1_In_Brackets()
    {
        Assert.Equal("x [^Y]",
            BracketLocator.ReplaceBracketContents("x [^y]", '^', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Invalid_ValidChar1_In_Brackets_Is_Unchanged()
    {
        Assert.Equal("x [^y]",
            BracketLocator.ReplaceBracketContents("x [^y]", ' ', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Digits_Are_Valid_In_Brackets()
    {
        Assert.Equal("[X]",
            BracketLocator.ReplaceBracketContents("[123]", '_', s => "X"));
    }

    [Fact]
    public void ReplaceBracketContents_Underscore_Is_Valid_In_Brackets()
    {
        Assert.Equal("[A_B]",
            BracketLocator.ReplaceBracketContents("[a_b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Nested_Brackets_Are_Unchanged()
    {
        // A nested '[' means the outer bracket contents can't be a valid
        // identifier, so the whole fragment is passed through untouched.
        Assert.Equal("[a[b]]",
            BracketLocator.ReplaceBracketContents("[a[b]]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Nested_Bracket_DoesNot_Affect_Later_Valid_Bracket()
    {
        Assert.Equal("[a[b] [C]",
            BracketLocator.ReplaceBracketContents("[a[b] [c]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Bracket_At_Start_With_Invalid_Char_Is_Unchanged()
    {
        Assert.Equal("[a b]",
            BracketLocator.ReplaceBracketContents("[a b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Valid_Bracket_After_Invalid_Is_Replaced()
    {
        Assert.Equal("x [a b] [C]",
            BracketLocator.ReplaceBracketContents("x [a b] [c]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Single_Char_Contents_Are_Replaced()
    {
        Assert.Equal("[A]",
            BracketLocator.ReplaceBracketContents("[a]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Closing_Bracket_Without_Opening_Is_Unchanged()
    {
        Assert.Equal("x ] y [B]",
            BracketLocator.ReplaceBracketContents("x ] y [b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Trailing_Bracket_After_Replacement_Is_Unchanged()
    {
        // a ']' right after a replaced bracket does not start a new replacement
        Assert.Equal("[A]b]",
            BracketLocator.ReplaceBracketContents("[a]b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Ignores_Brackets_After_Doubled_Quote()
    {
        // 'it''s [a b]' is a single string literal containing [a b]
        Assert.Equal("x = 'it''s [a b]'",
            BracketLocator.ReplaceBracketContents("x = 'it''s [a b]'", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Replaces_After_Quoted_String()
    {
        Assert.Equal("x = 'q' [B]",
            BracketLocator.ReplaceBracketContents("x = 'q' [b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Unclosed_Quote_Skips_Rest()
    {
        Assert.Equal("x = 'abc [b]",
            BracketLocator.ReplaceBracketContents("x = 'abc [b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Bracket_Opened_Before_Quote_Is_Unchanged()
    {
        // the quote invalidates the bracket; the ']' inside the quoted
        // section does not close it
        Assert.Equal("x [a' b]",
            BracketLocator.ReplaceBracketContents("x [a' b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Ignores_Brackets_In_Double_Quoted_Text()
    {
        // double quotes are identifier quoting in Postgres/Oracle/Firebird
        // and string delimiters in T-SQL, so their contents are skipped
        Assert.Equal("x = \"a [b] c\"",
            BracketLocator.ReplaceBracketContents("x = \"a [b] c\"", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Ignores_Brackets_In_Backtick_Quoted_Text()
    {
        Assert.Equal("x = `a [b] c`",
            BracketLocator.ReplaceBracketContents("x = `a [b] c`", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Apostrophe_In_Double_Quotes_Does_Not_End_Quote()
    {
        // only the same quote character ends a quoted section
        Assert.Equal("x = \"it's [b] ok\"",
            BracketLocator.ReplaceBracketContents("x = \"it's [b] ok\"", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Double_Quote_In_Single_Quotes_Does_Not_End_Quote()
    {
        Assert.Equal("x = 'say \"hi\" [b]'",
            BracketLocator.ReplaceBracketContents("x = 'say \"hi\" [b]'", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Backtick_In_Single_Quotes_Does_Not_End_Quote()
    {
        Assert.Equal("x = 'a `b` [b]'",
            BracketLocator.ReplaceBracketContents("x = 'a `b` [b]'", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Replaces_After_Double_Quoted_String()
    {
        Assert.Equal("x = \"q\" [B]",
            BracketLocator.ReplaceBracketContents("x = \"q\" [b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Unclosed_Double_Quote_Skips_Rest()
    {
        Assert.Equal("x = \"abc [b]",
            BracketLocator.ReplaceBracketContents("x = \"abc [b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_With_Same_Replacement_Is_Unchanged()
    {
        Assert.Equal("[abc]",
            BracketLocator.ReplaceBracketContents("[abc]", '_', s => s));
    }

    [Fact]
    public void ReplaceBrackets_Null_Returns_Null()
    {
        Assert.Null(BracketLocator.ReplaceBrackets(null, SqliteDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Empty_Returns_Empty()
    {
        Assert.Equal("", BracketLocator.ReplaceBrackets("", SqliteDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Quotes_Identifier_With_Dialect()
    {
        Assert.Equal("\"Field\"",
            BracketLocator.ReplaceBrackets("[Field]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Already_Quoted_Identifier_For_Sqlite()
    {
        Assert.Equal("[Field]",
            BracketLocator.ReplaceBrackets("[Field]", SqliteDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Quotes_Identifier_With_Space()
    {
        Assert.Equal("\"My Field\"",
            BracketLocator.ReplaceBrackets("[My Field]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Array_Indexer_Like_Expressions()
    {
        Assert.Equal("a[5]",
            BracketLocator.ReplaceBrackets("a[5]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Bracket_Without_Closing()
    {
        Assert.Equal("[abc",
            BracketLocator.ReplaceBrackets("[abc", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Quotes_Bracketed_Identifier_Followed_By_Alias()
    {
        Assert.Equal("\"abc\"d",
            BracketLocator.ReplaceBrackets("[abc]d", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Escaped_Closing_Bracket_In_Identifier()
    {
        Assert.Equal("\"a]b\"",
            BracketLocator.ReplaceBrackets("[a]]b]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_DoesNotPair_Bracket_Across_Comment_And_Still_Translates_Later_Identifier()
    {
        Assert.Equal("SELECT [A /* ] */ FROM \"T\"",
            BracketLocator.ReplaceBrackets("SELECT [A /* ] */ FROM [T]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_DoesNotPair_Bracket_Across_Quoted_Text()
    {
        Assert.Equal("SELECT [A ']' + \"T\"",
            BracketLocator.ReplaceBrackets("SELECT [A ']' + [T]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Empty_Brackets()
    {
        Assert.Equal("[]",
            BracketLocator.ReplaceBrackets("[]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Numeric_Brackets()
    {
        Assert.Equal("[5]",
            BracketLocator.ReplaceBrackets("[5]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Brackets_Containing_Quote()
    {
        Assert.Equal("[a'b]",
            BracketLocator.ReplaceBrackets("[a'b]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Keeps_Nested_Brackets()
    {
        Assert.Equal("[a[b]]",
            BracketLocator.ReplaceBrackets("[a[b]]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Ignores_Brackets_In_Quotes()
    {
        Assert.Equal("x = 'a [b] c'",
            BracketLocator.ReplaceBrackets("x = 'a [b] c'", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Quotes_Identifier_After_Dot()
    {
        Assert.Equal("a.\"Field\" = 5",
            BracketLocator.ReplaceBrackets("a.[Field] = 5", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Ignores_Brackets_In_Double_Quotes()
    {
        Assert.Equal("\"a\" = \"x [b] y\"",
            BracketLocator.ReplaceBrackets("[a] = \"x [b] y\"", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Ignores_Brackets_In_Backticks()
    {
        Assert.Equal("\"a\" = `x [b] y`",
            BracketLocator.ReplaceBrackets("[a] = `x [b] y`", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Apostrophe_In_Double_Quotes_Does_Not_End_Quote()
    {
        Assert.Equal("\"a\" = \"it's [b]\"",
            BracketLocator.ReplaceBrackets("[a] = \"it's [b]\"", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Double_Quote_In_Single_Quotes_Does_Not_End_Quote()
    {
        Assert.Equal("\"a\" = 'say \"hi\" [b]'",
            BracketLocator.ReplaceBrackets("[a] = 'say \"hi\" [b]'", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Quotes_After_Double_Quoted_String()
    {
        Assert.Equal("\"a\" = \"q\" + \"b\"",
            BracketLocator.ReplaceBrackets("[a] = \"q\" + [b]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Unclosed_Double_Quote_Keeps_Rest()
    {
        Assert.Equal("\"a\" = \"x [b] y",
            BracketLocator.ReplaceBrackets("[a] = \"x [b] y", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Does_Not_Translate_Inside_Line_Comments()
    {
        Assert.Equal("SELECT \"A\" FROM T -- [NotCol]",
            BracketLocator.ReplaceBrackets("SELECT [A] FROM T -- [NotCol]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Apostrophe_In_Comment_Does_Not_Poison_Rest()
    {
        Assert.Equal("SELECT \"A\" -- don't\nFROM \"T\"",
            BracketLocator.ReplaceBrackets("SELECT [A] -- don't\nFROM [T]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_DashDash_Inside_String_Is_Not_A_Comment()
    {
        Assert.Equal("SELECT '--' , \"A\"",
            BracketLocator.ReplaceBrackets("SELECT '--' , [A]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Does_Not_Translate_Inside_Block_Comments()
    {
        Assert.Equal("SELECT \"A\" /* [x] */ FROM \"T\"",
            BracketLocator.ReplaceBrackets("SELECT [A] /* [x] */ FROM [T]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Quote_And_DashDash_Inside_Block_Comment_Are_Inert()
    {
        Assert.Equal("SELECT \"A\" /* it's -- [x] */ FROM \"T\"",
            BracketLocator.ReplaceBrackets("SELECT [A] /* it's -- [x] */ FROM [T]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Lone_Carriage_Return_Does_Not_End_Line_Comment()
    {
        Assert.Equal("SELECT \"A\" -- a\rb = [x]",
            BracketLocator.ReplaceBrackets("SELECT [A] -- a\rb = [x]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBracketContents_Does_Not_Translate_Inside_Block_Comments()
    {
        Assert.Equal("[A] /* [b] */ [C]",
            BracketLocator.ReplaceBracketContents("[a] /* [b] */ [c]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Does_Not_Translate_Inside_Line_Comments()
    {
        Assert.Equal("[A] -- [b]",
            BracketLocator.ReplaceBracketContents("[a] -- [b]", '_', s => s.ToUpperInvariant()));
    }

    [Fact]
    public void ReplaceBracketContents_Apostrophe_In_Comment_Does_Not_Poison_Rest()
    {
        Assert.Equal("[A] -- don't\n[B]",
            BracketLocator.ReplaceBracketContents("[a] -- don't\n[b]", '_', s => s.ToUpperInvariant()));
    }

    [Theory]
    [InlineData('\'')]
    [InlineData('"')]
    [InlineData('`')]
    public void ReplaceBracketContents_Doubled_Quote_Stays_Inside_Region(char quote)
    {
        // Doubled quotes are escaped quotes, not region boundaries.
        var q = quote.ToString();
        Assert.Equal($"x = {q}a{q}{q}[b] c{q} [D]",
            BracketLocator.ReplaceBracketContents($"x = {q}a{q}{q}[b] c{q} [d]", '_', s => s.ToUpperInvariant()));
    }

    [Theory]
    [InlineData('\'')]
    [InlineData('"')]
    [InlineData('`')]
    public void ReplaceBrackets_Doubled_Quote_Stays_Inside_Region(char quote)
    {
        var q = quote.ToString();
        Assert.Equal($"\"a\" = {q}x{q}{q}[b] y{q} + \"c\"",
            BracketLocator.ReplaceBrackets($"[a] = {q}x{q}{q}[b] y{q} + [c]", PostgresDialect.Instance));
    }

    [Fact]
    public void ReplaceBrackets_Quotes_The_Last_Name_In_An_Array()
    {
        Assert.Equal("ARRAY[T0.\"A\", T0.\"B\"] || \"C]D\"",
            BracketLocator.ReplaceBrackets("ARRAY[T0.[A], T0.[B]] || [C]]D]", PostgresDialect.Instance));
        Assert.Equal("T0.\"Tags\"[1] + T0.\"Tags\"[jB.\"Idx\"]",
            BracketLocator.ReplaceBrackets("T0.[Tags][1] + T0.[Tags][jB.[Idx]]", PostgresDialect.Instance));
        Assert.Equal("COUNT(*)\"Cnt\", T0.\"A\"\"B\"",
            BracketLocator.ReplaceBrackets("COUNT(*)[Cnt], T0.[A][B]", PostgresDialect.Instance));
    }
}
