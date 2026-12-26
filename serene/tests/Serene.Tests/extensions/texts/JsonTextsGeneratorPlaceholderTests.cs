using Serenity.Localization;

namespace Serenity.Extensions;

public class JsonTextsGeneratorPlaceholderTests
{
    private class TestGenerator() : BaseJsonTextsGenerator(AppContext.BaseDirectory)
    {
        public bool ShouldReset(string translation, string text) => ShouldResetTranslation("Site.Test.Key", translation, text);
    }

    [Theory]
    [InlineData("{0} von {1}", "{0} of {1}", false)]
    [InlineData("{1} / {0}", "{0} of {1}", false)]
    [InlineData("{0} von", "{0} of {1}", true)]
    [InlineData("{0} {1} {2}", "{0} {1} {2} {3}", true)]
    [InlineData("Summe {0:N2}", "Total {0:N2}", false)]
    [InlineData("Summe {0}", "Total {0:N2}", false)]
    [InlineData("Summe", "Total {0:N2}", true)]
    [InlineData("Speichern", "Save", false)]
    public void Resets_A_Translation_That_Lost_A_Placeholder(string translation, string text, bool expected)
    {
        Assert.Equal(expected, new TestGenerator().ShouldReset(translation, text));
    }
}
