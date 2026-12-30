namespace Serenity.ComponentModel;

public class KeepUnlistedValuesTests
{
    private class TestServiceLookupAttribute() : ServiceLookupEditorBaseAttribute("ServiceLookup")
    {
    }

    private static object? GetOption(CustomEditorAttribute attribute)
    {
        var editorParams = new Dictionary<string, object?>();
        attribute.SetParams(editorParams);
        return editorParams.TryGetValue("keepUnlistedValues", out var value) ? value : "not set";
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Is_Passed_To_The_Editor_When_Set(bool value)
    {
        Assert.Equal(value, GetOption(new LookupEditorAttribute("Test") { KeepUnlistedValues = value }));
        Assert.Equal(value, GetOption(new TestServiceLookupAttribute() { KeepUnlistedValues = value }));
        Assert.Equal(value, GetOption(new EnumEditorAttribute() { KeepUnlistedValues = value }));
    }

    [Fact]
    public void Is_Not_Passed_When_Not_Set_So_The_Default_Of_The_Client_Applies()
    {
        Assert.Equal("not set", GetOption(new LookupEditorAttribute("Test")));
        Assert.Equal("not set", GetOption(new TestServiceLookupAttribute()));
        Assert.Equal("not set", GetOption(new EnumEditorAttribute()));
    }
}
