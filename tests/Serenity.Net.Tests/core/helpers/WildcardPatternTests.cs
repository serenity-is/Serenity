namespace Serenity;

public class WildcardPatternTests
{
    [Theory]
    [InlineData("aud_*", "aud_Events", true)]
    [InlineData("aud_*", "AUD_events", true)]
    [InlineData("aud_*", "audit", false)]
    [InlineData("*", "anything", true)]
    [InlineData("**", "", true)]
    [InlineData("Northwind.*", "Northwind.Order", true)]
    [InlineData("Northwind.*", "NorthwindXOrder", false)]
    [InlineData("dbo.Users", "DBO.users", true)]
    [InlineData("dbo.Users", "dbo.Users2", false)]
    [InlineData("a?c", "abc", true)]
    [InlineData("a?c", "abbc", false)]
    [InlineData("*_log", "exc_log", true)]
    [InlineData("(x)+[y]", "(x)+[y]", true)]
    public void Matches_Names(string pattern, string name, bool expected)
    {
        Assert.Equal(expected, new WildcardPattern(pattern).IsMatch(name));
    }

    [Fact]
    public void Null_Never_Matches()
    {
        Assert.False(new WildcardPattern("*").IsMatch(null));
        Assert.False(new WildcardPattern("a").IsMatch(null));
    }

    [Fact]
    public void Question_Mark_Can_Be_A_Character_Of_Its_Own()
    {
        var pattern = new WildcardPattern("a?c*", questionMark: false);
        Assert.True(pattern.IsMatch("a?cd"));
        Assert.False(pattern.IsMatch("abcd"));
        Assert.False(new WildcardPattern("a?c", questionMark: false).HasWildcards);
    }

    [Fact]
    public void Case_Can_Be_Kept()
    {
        Assert.False(new WildcardPattern("Aud_*", ignoreCase: false).IsMatch("aud_Events"));
        Assert.False(new WildcardPattern("Users", ignoreCase: false).IsMatch("users"));
        Assert.True(new WildcardPattern("Users", ignoreCase: false).IsMatch("Users"));
    }

    [Fact]
    public void Tells_Its_Kind()
    {
        Assert.True(new WildcardPattern("*").MatchesAll);
        Assert.False(new WildcardPattern("a*").MatchesAll);
        Assert.True(new WildcardPattern("a*").HasWildcards);
        Assert.False(new WildcardPattern("abc").HasWildcards);
        Assert.Equal("a*", new WildcardPattern("a*").ToString());
    }

    [Fact]
    public void Create_And_IsMatchAny()
    {
        var patterns = WildcardPattern.Create(["job_*", " ", null, " Users "]);
        Assert.Equal(["job_*", "Users"], patterns.Select(x => x.Pattern));
        Assert.True(WildcardPattern.IsMatchAny(patterns, "Orders", "job_Runs"));
        Assert.True(WildcardPattern.IsMatchAny(patterns, "users"));
        Assert.False(WildcardPattern.IsMatchAny(patterns, "Orders", null));
        Assert.False(WildcardPattern.IsMatchAny(null, "job_Runs"));
    }
}
