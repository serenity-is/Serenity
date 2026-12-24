namespace Serenity.ComponentModel;

/// <summary>
/// The options have to be of a type that the attribute syntax allows, otherwise this class can't be compiled.
/// </summary>
public class AttributeSyntaxTests
{
    private class TestColumns
    {
        [BooleanFormatter(ShowText = false, ShowHint = true)]
        public bool Boolean { get; set; }

        [CheckboxFormatter(ShowText = true, ShowCheckbox = false, ShowHint = false)]
        public bool Checkbox { get; set; }

        [RecordViewType("Test", SwitchPlacement = CardViewSwitchPlacement.Toolbar)]
        public string? View { get; set; }

        [LookupEditor("Test", CascadeField = "A", CascadeValue = 5, FilterField = "B", FilterValue = 6)]
        public int? Lookup { get; set; }

        [CheckLookupEditor("Test", CascadeField = "A", CascadeValue = 5, FilterField = "B", FilterValue = 6)]
        public string? CheckLookup { get; set; }
    }

    private static TAttribute Get<TAttribute>(string name) where TAttribute : Attribute =>
        typeof(TestColumns).GetProperty(name)!.GetCustomAttribute<TAttribute>()!;

    private static Dictionary<string, object?> ParamsOf(FormatterTypeAttribute attribute)
    {
        var result = new Dictionary<string, object?>();
        attribute.SetParams(result);
        return result;
    }

    [Fact]
    public void FormatterOptions_AreOnlySentWhenTheyAreSet()
    {
        var boolean = ParamsOf(Get<BooleanFormatterAttribute>(nameof(TestColumns.Boolean)));
        Assert.Equal(false, boolean["showText"]);
        Assert.Equal(true, boolean["showHint"]);

        var checkbox = ParamsOf(Get<CheckboxFormatterAttribute>(nameof(TestColumns.Checkbox)));
        Assert.Equal(true, checkbox["showText"]);
        Assert.Equal(false, checkbox["showCheckbox"]);
        Assert.Equal(false, checkbox["showHint"]);

        Assert.Empty(ParamsOf(new BooleanFormatterAttribute()));
        Assert.Empty(ParamsOf(new CheckboxFormatterAttribute()));
    }

    [Fact]
    public void SwitchPlacement_IsSentAsItsClientName()
    {
        var options = new Dictionary<string, object?>();
        var attribute = Get<RecordViewTypeAttribute>(nameof(TestColumns.View));
        attribute.SetParams(options);

        Assert.Equal("toolbar", options["switchPlacement"]);
        Assert.Equal(CardViewSwitchPlacement.Toolbar, attribute.SwitchPlacement);
        Assert.Equal(CardViewSwitchPlacement.Closest, new RecordViewTypeAttribute("Test").SwitchPlacement);
    }

    [Fact]
    public void CascadeAndFilterValues_CanBeNumbers()
    {
        var lookup = Get<LookupEditorAttribute>(nameof(TestColumns.Lookup));
        Assert.Equal(5, lookup.CascadeValue);
        Assert.Equal(6, lookup.FilterValue);

        var checkLookup = Get<CheckLookupEditorAttribute>(nameof(TestColumns.CheckLookup));
        Assert.Equal(5, checkLookup.CascadeValue);
        Assert.Equal(6, checkLookup.FilterValue);
    }
}
