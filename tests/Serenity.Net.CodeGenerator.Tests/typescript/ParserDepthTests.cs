namespace Serenity.TypeScript;

public class ParserDepthTests
{
    [Theory]
    [InlineData("(", ")")]
    [InlineData("[", "]")]
    [InlineData("<a>", "</a>")]
    [InlineData("f(() => {", "})")]
    public void Too_Deep_Nesting_Is_An_Exception(string open, string close)
    {
        var source = string.Concat(Enumerable.Repeat(open, 50000)) + string.Concat(Enumerable.Repeat(close, 50000));
        Assert.Throws<InsufficientExecutionStackException>(() => new Parser().ParseSourceFile("test.tsx", source));
    }

    [Theory]
    [InlineData("namespace ", "A.", "A {}")]
    [InlineData("let ", "[", "a")]
    [InlineData("type A = ", "[", "a")]
    [InlineData("x = ", "{a:", "1")]
    [InlineData("", "f(function(){", "")]
    [InlineData("", "if (a) {} else ", "a")]
    [InlineData("", "`${", "a")]
    [InlineData("type A = ", "{a:", "a")]
    [InlineData("type A = ", "A<", "a")]
    [InlineData("type A = ", "() => ", "a")]
    [InlineData("type A = a extends b ? c : ", "a extends b ? c : ", "d")]
    [InlineData("x = ", "a ? b : ", "1")]
    [InlineData("x = ", "!", "1")]
    [InlineData("x = ", "new ", "A")]
    [InlineData("", "x = ", "1")]
    [InlineData("x = ", "x => ", "1")]
    [InlineData("", "{", "")]
    [InlineData("", "class A { b = ", "1")]
    [InlineData("", "while (a) ", "b")]
    [InlineData("x = ", "<a b={", "1")]
    [InlineData("x = ", "a[", "1")]
    [InlineData("let ", "{a:", "b")]
    public void Too_Deep_Code_Is_An_Exception(string start, string repeat, string end)
    {
        var source = start + string.Concat(Enumerable.Repeat(repeat, 50000)) + end;
        Assert.Throws<InsufficientExecutionStackException>(() => new Parser().ParseSourceFile("test.tsx", source));
    }
}
