using System.Globalization;

namespace Serenity.Extensions;

public class DataTranslationStoreTests
{
    private static readonly DataTranslationAudit Audit = new(new DateTime(2026, 11, 30, 0, 0, 0, DateTimeKind.Utc), null, null);

    private static SharedLocalizationInfo Info => SharedLocalizationInfo.For(typeof(DataTranslationsTestRegionRow))!;

    [Fact]
    public void ApplyTranslations_Sets_The_First_Language_That_Has_A_Translation()
    {
        using var db = new DataTranslationsTestDb();
        using var connection = db.Open();
        connection.Insert(new DataTranslationsTestRegionRow { RegionId = 1, Name = "Eastern", Notes = "East notes", Code = "E" });
        connection.Insert(new DataTranslationsTestRegionRow { RegionId = 2, Name = "Western", Code = "W" });
        connection.Insert(new DataTranslationsTestRegionRow { RegionId = 3, Name = "Northern", Code = "N" });

        DataTranslationStore.Set(connection, Info, 1, "Name", "de", "Östlich", Audit);
        DataTranslationStore.Set(connection, Info, 2, "Name", "de-DE", "Westlich", Audit);
        DataTranslationStore.Set(connection, Info, 2, "Name", "de", "West (de)", Audit);
        DataTranslationStore.Set(connection, Info, 3, "Name", "fr", "Nord", Audit);
        DataTranslationStore.Set(connection, Info, 1, "Notes", "de-DE", "", Audit);

        var regions = connection.List<DataTranslationsTestRegionRow>(q => q.SelectTableFields().OrderBy(DataTranslationsTestRegionRow.Fields.RegionId));
        DataTranslationStore.ApplyTranslations(connection, regions, ["de-DE", "de"]);

        Assert.Equal(["Östlich", "Westlich", "Northern"], regions.Select(x => x.Name));
        // a removed translation and a field that is not localizable keep their values
        Assert.Equal("East notes", regions[0].Notes);
        Assert.Equal(["E", "W", "N"], regions.Select(x => x.Code));
    }

    [Fact]
    public void ApplyTranslations_Does_Nothing_Without_Languages_Or_Rows()
    {
        using var db = new DataTranslationsTestDb();
        using var connection = db.Open();
        var region = new DataTranslationsTestRegionRow { RegionId = 1, Name = "Eastern" };
        DataTranslationStore.ApplyTranslations(connection, [region], []);
        DataTranslationStore.ApplyTranslations(connection, Array.Empty<DataTranslationsTestRegionRow>(), ["de"]);
        Assert.Equal("Eastern", region.Name);
    }

    [Fact]
    public void ApplyTranslations_Only_Sets_The_Fields_It_Is_Given()
    {
        using var db = new DataTranslationsTestDb();
        using var connection = db.Open();
        DataTranslationStore.Set(connection, Info, 1, "Name", "de", "Östlich", Audit);
        DataTranslationStore.Set(connection, Info, 1, "Notes", "de", "Notizen", Audit);

        var region = new DataTranslationsTestRegionRow { RegionId = 1, Name = "Eastern" };
        DataTranslationStore.ApplyTranslations(connection, [region], ["de"], [DataTranslationsTestRegionRow.Fields.Name]);
        Assert.Equal("Östlich", region.Name);
        Assert.Null(region.Notes);
    }

    [Fact]
    public void A_Row_Lookup_Is_Translated_And_Cached_For_Each_Language()
    {
        using var db = new DataTranslationsTestDb();
        using (var connection = db.Open())
        {
            connection.Insert(new DataTranslationsTestRegionRow { RegionId = 1, Name = "Eastern", Code = "E" });
            connection.Insert(new DataTranslationsTestRegionRow { RegionId = 2, Name = "Western", Code = "W" });
            DataTranslationStore.Set(connection, Info, 1, "Name", "de", "Östlich", Audit);
            // not a field of the lookup, so its items must not get it
            DataTranslationStore.Set(connection, Info, 1, "Notes", "de", "Notizen", Audit);
        }

        var script = new RowLookupScript<DataTranslationsTestRegionRow>(db);
        List<DataTranslationsTestRegionRow> Items() =>
            [.. ((LookupScript.Data)script.GetScriptData()).Items.Cast<DataTranslationsTestRegionRow>()];

        var culture = CultureInfo.CurrentUICulture;
        try
        {
            CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("de-DE");
            Assert.Equal("de-DE", script.CacheSuffix);
            var items = Items();
            Assert.Equal(["Östlich", "Western"], items.OrderBy(x => x.RegionId).Select(x => x.Name));
            Assert.All(items, x => Assert.Null(x.Notes));

            CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("en-US");
            Assert.Equal("en-US", script.CacheSuffix);
            Assert.Equal(["Eastern", "Western"], Items().OrderBy(x => x.RegionId).Select(x => x.Name));
        }
        finally
        {
            CultureInfo.CurrentUICulture = culture;
        }
    }

    [Fact]
    public void The_Lookup_Of_A_Row_That_Doesnt_Localize_By_Default_Is_Not_Translated()
    {
        using var db = new DataTranslationsTestDb();
        var id = Guid.NewGuid();
        using (var connection = db.Open())
        {
            connection.Insert(new DataTranslationsTestGuidRow { Id = id, Name = "Eastern" });
            DataTranslationStore.Set(connection, SharedLocalizationInfo.For(typeof(DataTranslationsTestGuidRow))!, id, "Name", "de",
                "Östlich", Audit);
        }

        var script = new RowLookupScript<DataTranslationsTestGuidRow>(db);
        var culture = CultureInfo.CurrentUICulture;
        try
        {
            CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("de-DE");
            // one lookup for all the languages, as before
            Assert.Equal("", script.CacheSuffix);
            Assert.Equal("Eastern", Assert.Single(((LookupScript.Data)script.GetScriptData()).Items.Cast<DataTranslationsTestGuidRow>()).Name);
        }
        finally
        {
            CultureInfo.CurrentUICulture = culture;
        }
    }

    [Fact]
    public void The_Lookup_Of_A_Row_With_A_Localization_Table_Is_Translated_Too()
    {
        using var db = new DataTranslationsTestDb();
        db.CreateTable<DataTranslationsTestCategoryRow.RowFields>();
        db.CreateTable<DataTranslationsTestCategoryLangRow.RowFields>();
        using (var connection = db.Open())
        {
            connection.Insert(new DataTranslationsTestCategoryRow { CategoryId = 1, CategoryName = "Beverages", Description = "Drinks" });
            connection.Insert(new DataTranslationsTestCategoryRow { CategoryId = 2, CategoryName = "Seafood" });
            connection.Insert(new DataTranslationsTestCategoryLangRow { CategoryId = 1, LanguageId = "de", CategoryName = "Getränke", Description = "Getränke!" });
            connection.Insert(new DataTranslationsTestCategoryLangRow { CategoryId = 2, LanguageId = "de-DE", CategoryName = "Meeresfrüchte" });
            connection.Insert(new DataTranslationsTestCategoryLangRow { CategoryId = 2, LanguageId = "de", CategoryName = "Fisch" });
        }

        var script = new RowLookupScript<DataTranslationsTestCategoryRow>(db);
        var culture = CultureInfo.CurrentUICulture;
        try
        {
            CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("de-DE");
            Assert.Equal("de-DE", script.CacheSuffix);
            var items = ((LookupScript.Data)script.GetScriptData()).Items.Cast<DataTranslationsTestCategoryRow>()
                .OrderBy(x => x.CategoryId).ToList();
            Assert.Equal(["Getränke", "Meeresfrüchte"], items.Select(x => x.CategoryName));
            // not a field of the lookup
            Assert.All(items, x => Assert.Null(x.Description));
        }
        finally
        {
            CultureInfo.CurrentUICulture = culture;
        }
    }

    [Fact]
    public void Languages_Are_The_Language_And_Its_Fallbacks_Without_The_Invariant_One()
    {
        var registry = new Serenity.Localization.LocalTextRegistry();
        Assert.Equal(["de-DE", "de"], DataTranslationLanguages.For("de-DE", registry));
        // without a registry, the parent cultures
        Assert.Equal(["de-DE", "de"], DataTranslationLanguages.For("de-DE", null));
        Assert.Equal(["zh-Hant-TW", "zh-Hant", "zh"], DataTranslationLanguages.For("zh-Hant-TW", null));
        Assert.Empty(DataTranslationLanguages.For("", registry));
        Assert.Empty(DataTranslationLanguages.For(LocalText.InvariantLanguageID, registry));
    }
}
