namespace Serenity.Localization;

public class PropertyItemsTextPrefixProviderTests
{
    [AttributeUsage(AttributeTargets.Class)]
    private sealed class OptionsOfAttribute(string? prefix) : Attribute, IPropertyItemsTextPrefixProvider
    {
        public string? GetPropertyItemsTextPrefix(Type type) => prefix;
    }

    [OptionsOf("Options.My.")]
    private class MyOptions
    {
        [DisplayName("My title"), Hint("My hint"), Placeholder("My placeholder"), Category("My category")]
        public string? Title { get; set; }
    }

    [OptionsOf(null)]
    private class NoPrefixOptions
    {
        [DisplayName("My title")]
        public string? Title { get; set; }
    }

    [FormScript("Some.Form"), ColumnsScript("Some.Columns"), OptionsOf("Options.Other.")]
    private class AllOfThem
    {
    }

    [ColumnsScript("Some.Columns"), OptionsOf("Options.Other.")]
    private class ColumnsAndOther
    {
    }

    [FormScript]
    private class FullNameForm
    {
    }

    [ColumnsScript(LocalTextPrefix = "Custom.Prefix.")]
    private class CustomPrefixColumns
    {
    }

    private class Plain
    {
    }

    [DbSettings, DefaultSectionKey("DbSettings:Site:Mail")]
    [DisplayName("Mail"), System.ComponentModel.Description("The mail settings")]
    private class MailDbSettings
    {
        [DisplayName("Host")]
        public string? Host { get; set; }
    }

    [DbSettings]
    private class NoSectionDbSettings
    {
    }

    [Fact]
    public void AnAttributeThatImplementsTheInterface_GivesThePrefixOfItsClass()
    {
        Assert.Equal("Options.My.", PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(MyOptions)));
        Assert.Null(PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(NoPrefixOptions)));
        Assert.Null(PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(Plain)));
    }

    [Fact]
    public void TheFormAndTheColumnsAttributes_GiveTheirPrefixes_AsBefore()
    {
        Assert.Equal("Forms." + typeof(FullNameForm).FullName + ".",
            PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(FullNameForm)));
        Assert.Equal("Custom.Prefix.", PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(CustomPrefixColumns)));
    }

    [Fact]
    public void TheForm_ThenTheColumns_ComeBeforeTheOthers()
    {
        Assert.Equal("Forms.Some.Form.", PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(AllOfThem)));
        Assert.Equal("Columns.Some.Columns.", PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(ColumnsAndOther)));
    }

    [Fact]
    public void TheTextsOfTheProperties_AreRegisteredWithThePrefix()
    {
        var registry = new LocalTextRegistry();
        registry.AddPropertyItemsTexts(new MockTypeSource(typeof(MyOptions), typeof(NoPrefixOptions), typeof(Plain)));

        Assert.Equal("My title", registry.TryGet(LocalText.InvariantLanguageID, "Options.My.Title", false));
        Assert.Equal("My hint", registry.TryGet(LocalText.InvariantLanguageID, "Options.My.Title_Hint", false));
        Assert.Equal("My placeholder", registry.TryGet(LocalText.InvariantLanguageID, "Options.My.Title_Placeholder", false));
        Assert.Equal("My category", registry.TryGet(LocalText.InvariantLanguageID, "Options.My.Categories.My category", false));
        Assert.DoesNotContain(registry.GetAllTexts(false), x => x.Value == "My title" && x.Key.Key != "Options.My.Title");
    }

    [Fact]
    public void DbSettings_HaveThePrefixOfAFormOfTheirSectionKey_AndTheTextsOfTheirClass()
    {
        Assert.Equal("Forms.DbSettings.Site.Mail.", PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(MailDbSettings)));
        Assert.Null(PropertyItemsLocalTextRegistration.GetPropertyItemsTextPrefix(typeof(NoSectionDbSettings)));

        var registry = new LocalTextRegistry();
        var typeSource = new MockTypeSource(typeof(MailDbSettings), typeof(NoSectionDbSettings));
        registry.AddImplicitTexts(typeSource);
        registry.AddPropertyItemsTexts(typeSource);

        Assert.Equal("Mail", registry.TryGet(LocalText.InvariantLanguageID, "Forms.DbSettings.Site.Mail.GroupTitle", false));
        Assert.Equal("The mail settings", registry.TryGet(LocalText.InvariantLanguageID, "Forms.DbSettings.Site.Mail.GroupDescription", false));
        Assert.Equal("Host", registry.TryGet(LocalText.InvariantLanguageID, "Forms.DbSettings.Site.Mail.Host", false));
    }
}
