namespace Serenity.Testing;

public class MockTypeSourceTests
{
    [Fact]
    public void GetAssemblyAttributes_Returns_Only_The_Attributes_Of_The_Type()
    {
        var obsolete = new ObsoleteAttribute();
        var description = new DescriptionAttribute("x");
        var typeSource = new MockTypeSource([], [obsolete, description]);

        Assert.Same(description, Assert.Single(typeSource.GetAssemblyAttributes(typeof(DescriptionAttribute))));
        Assert.Empty(typeSource.GetAssemblyAttributes(typeof(CategoryAttribute)));
        Assert.Equal(2, typeSource.GetAssemblyAttributes(typeof(Attribute)).Count());
    }
}
