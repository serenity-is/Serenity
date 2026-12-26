using System.Globalization;

namespace Serenity.CodeGeneration;

public partial class ViewPathsGeneratorTests
{
    [Fact]
    public void View_With_The_Name_Of_A_Folder_Gets_An_Underscore()
    {
        var code = GenerateViews("Modules/Common/Dashboard.cshtml", "Modules/Common/Dashboard/Part.cshtml");
        Assert.Contains("const string Dashboard_ = \"~/Modules/Common/Dashboard.cshtml\"", code);
        Assert.Contains("static partial class Dashboard" + Environment.NewLine, code);
        Assert.Contains("const string Part = \"~/Modules/Common/Dashboard/Part.cshtml\"", code);
    }

    [Fact]
    public void Views_With_The_Same_Constant_Name_Get_Different_Names()
    {
        var code = GenerateViews("Modules/Common/a-b.cshtml", "Modules/Common/a_b.cshtml");
        Assert.Contains("const string A_b =", code);
        Assert.Contains("const string A_b_ =", code);
    }

    [Fact]
    public void View_Can_Not_Have_The_Name_Of_The_Root_Class()
    {
        Assert.Contains("const string Views_ =", GenerateViews("Views/Views.cshtml"));
    }

    [Fact]
    public void Names_Do_Not_Depend_On_The_Culture()
    {
        var old = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = new CultureInfo("tr-TR");
        try
        {
            var code = GenerateViews("Modules/invoice/index.cshtml");
            Assert.Contains("class Invoice", code);
            Assert.Contains("const string Index =", code);
        }
        finally
        {
            CultureInfo.CurrentCulture = old;
        }
    }
}
