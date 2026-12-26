using System.Globalization;

namespace Serenity.CodeGeneration;

public partial class EsmEntryPointsGeneratorTests
{
    [Fact]
    public void Page_With_The_Name_Of_A_Folder_Gets_An_Underscore()
    {
        var code = Generate("Modules/Sales/CustomerPage.ts", "Modules/Sales/CustomerPage/DetailPage.ts");
        Assert.Contains("const string CustomerPage_ = \"~/esm/Modules/Sales/CustomerPage.js\"", code);
        Assert.Contains("static partial class CustomerPage" + Environment.NewLine, code);
        Assert.Contains("const string CustomerPage = \"~/esm/Modules/Sales/CustomerPage.js\"", code); // the short name
    }

    [Fact]
    public void Pages_With_The_Same_Constant_Name_Get_Different_Names()
    {
        var code = Generate("Modules/Sales/my-Page.ts", "Modules/Sales/my_Page.ts");
        Assert.Contains("const string My_Page =", code);
        Assert.Contains("const string My_Page_ =", code);
    }

    [Fact]
    public void Names_Do_Not_Depend_On_The_Culture()
    {
        var old = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = new CultureInfo("tr-TR");
        try
        {
            var code = Generate("Modules/invoice/indexPage.ts");
            Assert.Contains("class Invoice", code);
            Assert.Contains("const string IndexPage =", code);
        }
        finally
        {
            CultureInfo.CurrentCulture = old;
        }
    }
}
