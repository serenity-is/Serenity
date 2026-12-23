using Serenity.Localization;
using System.IO;

namespace Serene.Administration.Repositories;

public class TranslationRepositoryTests
{
    [FormScript("CategoryKeys")]
    private class FormWithCategories
    {
        [Category("Site.LegacyCategory")]
        public string? LegacyKey { get; set; }

        [CategoryName("Site.LiteralCategory")]
        public string? Literal { get; set; }

        [CategoryName("Invariant category", TextKey = "Site.ExplicitCategory")]
        public string? ExplicitKey { get; set; }

        [CategoryName(TextKey = "Site.KeyOnlyCategory")]
        public string? KeyOnly { get; set; }
    }

    [Fact]
    public void GetAllAvailableLocalTextKeys_Resolves_Form_Category_Attributes()
    {
        var repository = new TranslationRepository(new NullRequestContext(), null!,
            new LocalTextRegistry(), new MockTypeSource(typeof(FormWithCategories)));

        var keys = repository.GetAllAvailableLocalTextKeys();

        Assert.Contains("Site.LegacyCategory", keys);
        Assert.Contains("Forms.CategoryKeys.Categories.Site.LiteralCategory", keys);
        Assert.Contains("Site.ExplicitCategory", keys);
        Assert.Contains("Site.KeyOnlyCategory", keys);
    }

    [Theory]
    [InlineData("tr")]
    [InlineData("zh-Hans")]
    public void List_Has_The_Texts_That_Were_Saved_Before(string languageId)
    {
        var folder = Directory.CreateTempSubdirectory("serene-texts");
        try
        {
            var environment = new MockHostEnvironment { ContentRootPath = folder.FullName };
            var path = TranslationRepository.GetUserTextsFilePath(environment, languageId);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllText(path, """{ "Test.One": "First", "Test": { "Two": "Second" } }""");
            var repository = new TranslationRepository(new NullRequestContext(), environment,
                new LocalTextRegistry(), new MockTypeSource());

            var items = repository.List(new() { TargetLanguageID = languageId }).Entities;

            Assert.Equal("First", items.Single(x => x.Key == "Test.One").CustomText);
            Assert.Equal("Second", items.Single(x => x.Key == "Test.Two").CustomText);
        }
        finally
        {
            folder.Delete(true);
        }
    }

    [Fact]
    public void GetUserTextsFilePath_Refuses_A_Path_As_Language()
    {
        Assert.Throws<ArgumentException>(() => TranslationRepository.GetUserTextsFilePath(new MockHostEnvironment(), "../en"));
    }
}
