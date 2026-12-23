namespace Serenity.Web;

public class CssScannerTests
{
    [Theory]
    [InlineData("", "")]
    [InlineData("@layer a, b;@layer b{}@layer c{}", "a,b,c")]
    [InlineData("@layer a{@layer b, c;@layer d{@layer e{}}}@layer b{}", "a,a.b,a.c,a.d,a.d.e,b")]
    [InlineData("@layer a.b{@layer c{}}", "a.b,a.b.c")]
    [InlineData("@media print{@supports (x:y){@layer a{}}}@layer b{}", "a,b")]
    [InlineData("@layer{@layer a{}}@layer b{}", "b")]
    [InlineData("/* @layer x{} */.a{content:\"@layer y{}\";background:url(@layer z{})}@layer /* c */ a{}", "a")]
    [InlineData("@layers x{}@layer 1x{}@LAYER a", "a")]
    public void Finds_The_Layers_In_Order(string css, string expected)
    {
        Assert.Equal(expected, string.Join(",", new CssScanner(css).LayerNames));
    }

    [Theory]
    [InlineData("@media print{.a{background:URL( 'a)' );color:red}}", true)]
    [InlineData(".a{width:calc((1px + 2px) * 3)}", true)]
    [InlineData(".myurl(a}", false)]
    [InlineData(".a{background:url(x", false)]
    [InlineData(".a{width:calc(1px}", false)]
    [InlineData(".a{", false)]
    [InlineData("}", false)]
    [InlineData("/*", false)]
    [InlineData("\"", false)]
    [InlineData("\\", true)]
    [InlineData(".a{content:\"x\\\ny}\"}", true)]
    [InlineData(".a{content:\"x\\\r\ny}\"}", true)]
    [InlineData("@layer", true)]
    public void Knows_If_It_Can_Be_Wrapped(string css, bool expected)
    {
        Assert.Equal(expected, new CssScanner(css).CanBeWrapped);
    }
}
