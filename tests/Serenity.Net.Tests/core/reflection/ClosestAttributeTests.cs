namespace Serenity.Reflection;

/// <summary>
/// A property can have another attribute of the same family than its base class, interface or combination attribute, e.g.
/// another editor type, of which the closest one is used.
/// </summary>
public class ClosestAttributeTests
{
    private class ComboAttribute : Attribute, IIntrinsicPropertyAttributeProvider
    {
        [TextAreaEditor]
        public object PropertyAttributes { get; set; } = null!;
    }

    private interface IForm
    {
        [TextAreaEditor]
        string? OwnAndInterface { get; set; }

        [TextAreaEditor]
        string? BaseAndInterface { get; set; }

        [Combo]
        string? OwnAndInterfaceCombo { get; set; }
    }

    private class BaseForm
    {
        [TextAreaEditor]
        public virtual string? OwnAndBase { get; set; }

        [HtmlContentEditor]
        public virtual string? BaseAndInterface { get; set; }

        [HtmlContentEditor]
        public virtual string? ComboAndBase { get; set; }
    }

    private class Form : BaseForm, IForm
    {
        [HtmlContentEditor]
        public string? OwnAndInterface { get; set; }

        [HtmlContentEditor]
        public override string? OwnAndBase { get; set; }

        public override string? BaseAndInterface { get; set; }

        [Combo, HtmlContentEditor]
        public string? OwnAndCombo { get; set; }

        [Combo]
        public override string? ComboAndBase { get; set; }

        [HtmlContentEditor]
        public string? OwnAndInterfaceCombo { get; set; }

        [HtmlContentEditor, TextAreaEditor]
        public string? TwoOwn { get; set; }
    }

    [Theory]
    [InlineData(nameof(Form.OwnAndInterface), typeof(HtmlContentEditorAttribute))]
    [InlineData(nameof(Form.OwnAndBase), typeof(HtmlContentEditorAttribute))]
    [InlineData(nameof(Form.BaseAndInterface), typeof(HtmlContentEditorAttribute))]
    [InlineData(nameof(Form.OwnAndCombo), typeof(HtmlContentEditorAttribute))]
    [InlineData(nameof(Form.ComboAndBase), typeof(TextAreaEditorAttribute))]
    [InlineData(nameof(Form.OwnAndInterfaceCombo), typeof(HtmlContentEditorAttribute))]
    public void TheClosestAttribute_IsUsed(string name, Type expected)
    {
        var property = typeof(Form).GetProperty(name)!;

        Assert.IsType(expected, new WrappedProperty(property).GetAttribute<EditorTypeAttribute>());
        Assert.IsType(expected, property.GetPropertyAttribute<EditorTypeAttribute>());
    }

    [Fact]
    public void TwoAttributes_ThatAreEquallyClose_AreAmbiguous()
    {
        var property = typeof(Form).GetProperty(nameof(Form.TwoOwn))!;

        Assert.Throws<AmbiguousMatchException>(() => new WrappedProperty(property).GetAttribute<EditorTypeAttribute>());
        Assert.Throws<AmbiguousMatchException>(() => property.GetPropertyAttribute<EditorTypeAttribute>());
    }

    [Fact]
    public void TheOtherOrigins_AreOnlyUsedWhenAskedFor()
    {
        var property = new WrappedProperty(typeof(Form).GetProperty(nameof(Form.ComboAndBase))!);

        Assert.IsType<HtmlContentEditorAttribute>(property.GetAttribute<EditorTypeAttribute>(AttributeOrigin.Inherit));
        Assert.IsType<TextAreaEditorAttribute>(property.GetAttribute<EditorTypeAttribute>(AttributeOrigin.Intrinsic));
        Assert.Null(property.GetAttribute<EditorTypeAttribute>(AttributeOrigin.Explicit));
    }
}
