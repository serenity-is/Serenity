namespace Serenity.Data;

public class T0ReferenceRemoverTests
{
    [Fact]
    public void RemoveT0Aliases_Null_Throws_ArgumentNullException()
    {
        Assert.Throws<ArgumentNullException>(() => T0ReferenceRemover.RemoveT0Aliases(null));
    }

    [Fact]
    public void RemoveT0Aliases_Removes_Simple_T0_Reference()
    {
        Assert.Equal("Field", T0ReferenceRemover.RemoveT0Aliases("T0.Field"));
    }

    [Fact]
    public void RemoveT0Aliases_Removes_BracketQuoted_T0_Qualifier()
    {
        Assert.Equal("[Col]", T0ReferenceRemover.RemoveT0Aliases("[T0].[Col]"));
        Assert.Equal("[Col].Name", T0ReferenceRemover.RemoveT0Aliases("[T0].[Col].Name"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_Dots_Inside_BracketQuoted_Identifier()
    {
        Assert.Equal("[My.Table]", T0ReferenceRemover.RemoveT0Aliases("[My.Table]"));
    }

    [Fact]
    public void RemoveT0Aliases_Is_Case_Insensitive_For_T()
    {
        Assert.Equal("field", T0ReferenceRemover.RemoveT0Aliases("t0.field"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_Other_Aliases()
    {
        Assert.Equal("T1.Field", T0ReferenceRemover.RemoveT0Aliases("T1.Field"));
    }

    [Fact]
    public void RemoveT0Aliases_Removes_Only_T0_In_Mixed_Expression()
    {
        Assert.Equal("a = T1.b", T0ReferenceRemover.RemoveT0Aliases("T0.a = T1.b"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_Longer_T_Identifiers()
    {
        Assert.Equal("T012.Field", T0ReferenceRemover.RemoveT0Aliases("T012.Field"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_T0_As_Part_Of_Longer_Identifier()
    {
        Assert.Equal("xT0.Field", T0ReferenceRemover.RemoveT0Aliases("xT0.Field"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_T0_Reference_In_Quotes()
    {
        Assert.Equal("'T0.Field'", T0ReferenceRemover.RemoveT0Aliases("'T0.Field'"));
    }

    [Fact]
    public void RemoveT0Aliases_Removes_Trailing_T0_Dot()
    {
        Assert.Equal("", T0ReferenceRemover.RemoveT0Aliases("T0."));
    }

    [Fact]
    public void RemoveT0Aliases_Removes_T0_After_Other_Alias()
    {
        Assert.Equal("a.b", T0ReferenceRemover.RemoveT0Aliases("a.T0.b"));
    }

    [Fact]
    public void RemoveT0Aliases_Removes_All_T0_References()
    {
        Assert.Equal("a + b", T0ReferenceRemover.RemoveT0Aliases("T0.a + T0.b"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_Expression_Without_T0()
    {
        Assert.Equal("Field", T0ReferenceRemover.RemoveT0Aliases("Field"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_Quoted_Dotted_Identifier()
    {
        Assert.Equal("\"t0.b\"", T0ReferenceRemover.RemoveT0Aliases("\"t0.b\""));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_T0_In_Block_Comment()
    {
        Assert.Equal("a /* t0.b */", T0ReferenceRemover.RemoveT0Aliases("T0.a /* t0.b */"));
    }

    [Fact]
    public void RemoveT0Aliases_Keeps_T0_In_Line_Comment()
    {
        Assert.Equal("a -- t0.b", T0ReferenceRemover.RemoveT0Aliases("T0.a -- t0.b"));
    }

    [Theory]
    [InlineData("ARRAY[T0.[A], T0.[B]]", "ARRAY[[A], [B]]")]
    [InlineData("T0.Tags[T0.Idx]", "Tags[Idx]")]
    [InlineData("[T0].[A][1]", "[A][1]")]
    [InlineData("\u00e9t0.X", "\u00e9t0.X")]
    public void Removes_The_Alias_In_Arrays_But_Not_The_End_Of_Another_One(string expression, string expected)
    {
        Assert.Equal(expected, T0ReferenceRemover.RemoveT0Aliases(expression));
    }
}
