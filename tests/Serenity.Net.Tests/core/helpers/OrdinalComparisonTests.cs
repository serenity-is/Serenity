using System.Globalization;

namespace Serenity;

public class OrdinalComparisonTests
{
    private class HRRow;

    private class URLLookup;

    [Theory]
    [InlineData("sq")]
    [InlineData("cy")]
    [InlineData("en")]
    public void TheKeyOfALookup_DoesNotDependOnTheLanguageOfTheServer(string culture)
    {
        var current = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = new CultureInfo(culture);
        try
        {
            Assert.EndsWith("HR", LookupScriptAttribute.AutoLookupKeyFor(typeof(HRRow)), StringComparison.Ordinal);
            Assert.EndsWith("URL", LookupScriptAttribute.AutoLookupKeyFor(typeof(URLLookup)), StringComparison.Ordinal);
        }
        finally
        {
            CultureInfo.CurrentCulture = current;
        }
    }
}
