using System.Globalization;
using Serenity.Localization;

namespace Serenity.Web;

public class LocalTextDataScriptTests
{
    private static (LocalTextDataScript script, LocalTextRegistry registry) Create(string? query = null)
    {
        var registry = new LocalTextRegistry();
        registry.Add("en", "Site.Title", "Title");
        registry.Add("en", "Other.Key", "Other");
        registry.Add("invariant", "Site.Fallback", "Fallback");

        var accessor = new MockHttpContextAccessor { HttpContext = new DefaultHttpContext() };
        if (query != null)
            accessor.HttpContext!.Request.QueryString = new QueryString(query);

        var packages = new LocalTextPackages
        {
            ["Site"] = "^Site\\.",
            ["Other"] = "^Other\\."
        };

        var script = new LocalTextDataScript(registry,
            Microsoft.Extensions.Options.Options.Create(packages), accessor);
        return (script, registry);
    }

    [Fact]
    public void Constructor_Throws_For_Null_Arguments()
    {
        var registry = new LocalTextRegistry();
        var accessor = new MockHttpContextAccessor();
        var packages = Microsoft.Extensions.Options.Options.Create(new LocalTextPackages());

        Assert.Throws<ArgumentNullException>(() => new LocalTextDataScript(null!, packages, accessor));
        Assert.Throws<ArgumentNullException>(() => new LocalTextDataScript(registry, null!, accessor));
        Assert.Throws<ArgumentNullException>(() => new LocalTextDataScript(registry, packages, null!));
    }

    [Fact]
    public void CacheSuffix_Uses_Language_And_Package()
    {
        var (script, _) = Create("?lang=en&pack=Site");
        Assert.Equal("en:Site", script.CacheSuffix);
    }

    [Fact]
    public void CacheSuffix_Falls_Back_For_Invalid_Language()
    {
        var (script, _) = Create("?lang=invalid-lang&pack=Site");
        var languageId = CultureInfo.CurrentUICulture.Name.TrimToNull() ?? "invariant";
        Assert.Equal(languageId + ":Site", script.CacheSuffix);
    }

    [Fact]
    public void CacheSuffix_Falls_Back_For_Unknown_Package()
    {
        var (script, _) = Create("?lang=en&pack=Unknown");
        Assert.Equal("en:Site", script.CacheSuffix);
    }

    [Fact]
    public void GetScriptData_Returns_Package_Texts()
    {
        var (script, _) = Create("?lang=en&pack=Site");

        var data = Assert.IsAssignableFrom<IDictionary<string, string>>(script.GetScriptData());

        Assert.Equal("Title", data["Site.Title"]);
        Assert.DoesNotContain("Other.Key", data.Keys);
    }

    [Fact]
    public void GetPackageData_Throws_For_Null_Registry()
    {
        Assert.Throws<ArgumentNullException>(() =>
            LocalTextDataScript.GetPackageData(null!, ".*", "en", false));
    }

    [Fact]
    public void GetPackageData_With_Empty_Includes_Returns_Empty()
    {
        var registry = new LocalTextRegistry();
        registry.Add("en", "Site.Title", "Title");

        var data = LocalTextDataScript.GetPackageData(registry, null, "en", false);

        Assert.Empty(data);
    }

    [Fact]
    public void GetPackageData_Uses_Default_Site_Includes()
    {
        var registry = new LocalTextRegistry();
        registry.Add("en", "Validation.Required", "Required");
        registry.Add("en", "Other.Key", "Other");

        var data = LocalTextDataScript.GetPackageData(registry, "Site", "en", false, "Site");

        Assert.Equal("Required", data["Validation.Required"]);
        Assert.DoesNotContain("Other.Key", data.Keys);
    }

    [Theory]
    [InlineData("?lang=en&pack=site", "en:Site")]
    [InlineData("?lang=en&pack=OTHER", "en:Other")]
    // uses the texts of its fallback
    [InlineData("?lang=en-GB&pack=Site", "en:Site")]
    [InlineData("?lang=tr-TR", "tr-TR:Site")]
    // languages without texts have the invariant ones
    [InlineData("?lang=tr", ":Site")]
    [InlineData("?lang=xx-YY", ":Site")]
    [InlineData("?lang=xx", ":Site")]
    public void CacheSuffix_Is_The_Same_For_The_Same_Texts(string query, string expected)
    {
        var (script, registry) = Create(query);
        registry.Add("tr-TR", "Site.Title", "Baslik");

        Assert.Equal(expected, script.CacheSuffix);
    }

    [Fact]
    public void CacheSuffix_Does_Not_Accept_A_Line_Break_After_The_Language()
    {
        var (script, _) = Create("?lang=en%0A");
        var languageId = CultureInfo.CurrentUICulture.Name.TrimToNull() ?? "invariant";
        Assert.Equal(languageId + ":Site", script.CacheSuffix);
    }

    [Theory]
    [InlineData("en-GB", null)]
    [InlineData("xx", null)]
    [InlineData("tr-TR", null)]
    [InlineData("tr", "tr")]
    [InlineData("tr-TR", "tr")]
    [InlineData("de", "tr")]
    public void Texts_Are_The_Same_As_The_Ones_Of_The_Requested_Language(string languageId, string? baseLanguageId)
    {
        var (script, registry) = Create("?lang=" + languageId);
        registry.BaseLanguageID = baseLanguageId;
        registry.SetLanguageFallback("de", "tr");
        registry.SetLanguageFallback("tr", "en");
        registry.Add("tr", "Site.Title", "Baslik");
        registry.Add("", "Site.Invariant", "Invariant");

        var expected = LocalTextDataScript.GetPackageData(registry, "^Site\\.", languageId, false, "Site");

        Assert.Equal(expected.OrderBy(x => x.Key),
            ((IDictionary<string, string>)script.GetScriptData()).OrderBy(x => x.Key));
    }

    private sealed class CountingRegistry : LocalTextRegistry, IGetAllTexts
    {
        public int Calls;

        IDictionary<LanguageIdKeyPair, string?> IGetAllTexts.GetAllTexts(bool pending)
        {
            Calls++;
            return GetAllTexts(pending);
        }
    }

    [Fact]
    public void All_Texts_Are_Not_Read_For_Each_Request_To_Find_The_Languages()
    {
        var registry = new CountingRegistry();
        registry.Add("en", "Site.Title", "Title");
        var accessor = new MockHttpContextAccessor { HttpContext = new DefaultHttpContext() };
        accessor.HttpContext!.Request.QueryString = new QueryString("?lang=en&pack=Site");
        var script = new LocalTextDataScript(registry, Microsoft.Extensions.Options.Options.Create(
            new LocalTextPackages { ["Site"] = "^Site\\." }), accessor);

        for (var i = 0; i < 5; i++)
            Assert.Equal("en:Site", script.CacheSuffix);

        Assert.Equal(1, registry.Calls);
    }
}
