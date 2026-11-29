namespace Serenity.ComponentModel;

public class ModuleAttributeAutoModuleTests
{
    [Module("Sales")]
    private class WithModule
    {
    }

    private class Derived : WithModule
    {
    }

    private class Plain
    {
    }

    [Theory]
    [InlineData("MyApp.Northwind", "Northwind")]
    [InlineData("MyApp.Northwind.Forms", "Northwind")]
    [InlineData("MyApp.Northwind.Columns", "Northwind")]
    [InlineData("MyApp.Northwind.Entities", "Northwind")]
    [InlineData("MyApp.Northwind.Enums", "Northwind")]
    [InlineData("MyApp.Northwind.Endpoints", "Northwind")]
    [InlineData("MyApp.Northwind.Pages", "Northwind")]
    [InlineData("MyApp.Northwind.Lookups", "Northwind")]
    [InlineData("MyApp.Northwind.Scripts", "Northwind")]
    [InlineData("MyApp.Northwind.Repositories", "Northwind")]
    [InlineData("MyApp.Northwind.RequestHandlers", "Northwind")]
    [InlineData("Serenity.Pro.Dashboards", "Pro.Dashboards")]
    [InlineData("Serenity.Pro.Dashboards.Forms", "Pro.Dashboards")]
    // only the last part, and only a whole part
    [InlineData("MyApp.Forms.Northwind", "Forms.Northwind")]
    [InlineData("MyApp.Northwind.Forms.Entities", "Northwind.Forms")]
    [InlineData("MyApp.Platforms", "Platforms")]
    // nothing to skip
    [InlineData("MyApp", "MyApp")]
    [InlineData("MyApp.Forms", "MyApp")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void AutoModuleFor_ANamespace_SkipsItsFirstPart_AndALastPartThatIsNeverOfAModule(string? @namespace, string expected)
    {
        Assert.Equal(expected, ModuleAttribute.AutoModuleFor(@namespace));
    }

    [Fact]
    public void AutoModuleFor_AType_TakesItsModuleAttribute_AlsoAnInheritedOne()
    {
        Assert.Equal("Sales", ModuleAttribute.AutoModuleFor(typeof(WithModule)));
        Assert.Equal("Sales", ModuleAttribute.AutoModuleFor(typeof(Derived)));
    }

    [Fact]
    public void AutoModuleFor_AType_TakesTheOneOfItsNamespace_Otherwise()
    {
        // Serenity.ComponentModel
        Assert.Equal("ComponentModel", ModuleAttribute.AutoModuleFor(typeof(Plain)));
        Assert.Throws<ArgumentNullException>(() => ModuleAttribute.AutoModuleFor((Type)null!));
    }

    [Fact]
    public void TheKeyOfAForm_StartsWithTheModule()
    {
        Assert.Equal("Sales.WithModule", FormScriptAttribute.AutoFormKeyFor(typeof(WithModule)));
        Assert.Equal("ComponentModel.Plain", FormScriptAttribute.AutoFormKeyFor(typeof(Plain)));
        Assert.Equal(FormScriptAttribute.AutoFormKeyFor(typeof(Plain)), ColumnsScriptAttribute.AutoColumnsKeyFor(typeof(Plain)));
    }
}
