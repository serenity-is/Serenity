using System.Globalization;

namespace Serenity.Extensions;

public class ScribanEmailTemplateRendererTests
{
    private static string Render(string source, EmailTemplateFormat format, Dictionary<string, object?> values, CultureInfo? culture = null)
    {
        return new ScribanEmailTemplateRenderer().Parse(source, format).Render(values, culture);
    }

    [Fact]
    public void Fills_The_Placeholders_With_The_Names_As_Written()
    {
        Assert.Equal("Dear Jane Doe, North",
            Render("Dear {{ DisplayName }}, {{ Branch }}", EmailTemplateFormat.Text,
                new() { ["DisplayName"] = "Jane Doe", ["Branch"] = "North" }));
    }

    [Fact]
    public void Html_Encodes_The_Values_But_Not_The_Template()
    {
        Assert.Equal("<p>Dear &lt;b&gt;Jane&lt;/b&gt;</p>",
            Render("<p>Dear {{ DisplayName }}</p>", EmailTemplateFormat.Html, new() { ["DisplayName"] = "<b>Jane</b>" }));
    }

    [Fact]
    public void Html_Encodes_A_Value_Once_When_It_Is_Joined()
    {
        Assert.Equal("&lt;b&gt;!", Render("{{ DisplayName + \"!\" }}", EmailTemplateFormat.Html, new() { ["DisplayName"] = "<b>" }));
    }

    [Fact]
    public void Compares_The_Values_Before_Encoding()
    {
        Assert.Equal("yes", Render("{{ if Name == \"<b>\" }}yes{{ else }}no{{ end }}", EmailTemplateFormat.Html, new() { ["Name"] = "<b>" }));
    }

    [Fact]
    public void Raw_Writes_A_Value_As_It_Is()
    {
        var values = new Dictionary<string, object?> { ["Signature"] = "<i>Team</i>" };
        Assert.Equal("<i>Team</i>", Render("{{ raw Signature }}", EmailTemplateFormat.Html, values));
        Assert.Equal("<i>Team</i>", Render("{{ Signature | raw }}", EmailTemplateFormat.Html, values));
    }

    [Fact]
    public void Text_Format_Does_Not_Encode()
    {
        Assert.Equal("Tom & Jerry", Render("{{ Name }}", EmailTemplateFormat.Text, new() { ["Name"] = "Tom & Jerry" }));
    }

    [Fact]
    public void Formats_Numbers_In_The_Culture()
    {
        Assert.Equal("1234,5", Render("{{ Amount }}", EmailTemplateFormat.Text, new() { ["Amount"] = 1234.5m }, CultureInfo.GetCultureInfo("de-DE")));
        Assert.Equal("1234.5", Render("{{ Amount }}", EmailTemplateFormat.Text, new() { ["Amount"] = 1234.5m }));
    }

    [Fact]
    public void A_Value_That_Is_Not_Given_Fails()
    {
        var template = new ScribanEmailTemplateRenderer().Parse("Dear {{ DisplayNmae }}", EmailTemplateFormat.Text);
        Assert.Throws<EmailTemplateException>(() => template.Render(new Dictionary<string, object?> { ["DisplayName"] = "Jane" }));
    }

    [Fact]
    public void A_Null_Value_Is_Written_Empty()
    {
        Assert.Equal("Dear ", Render("Dear {{ DisplayName }}", EmailTemplateFormat.Text, new() { ["DisplayName"] = null }));
    }

    [Fact]
    public void A_Template_With_Errors_Throws_When_Parsed()
    {
        Assert.Throws<EmailTemplateException>(() => new ScribanEmailTemplateRenderer().Parse("{{ if }}", EmailTemplateFormat.Text));
    }

    [Fact]
    public void Include_Is_Not_Allowed()
    {
        var template = new ScribanEmailTemplateRenderer().Parse("{{ include \"secret.txt\" }}", EmailTemplateFormat.Text);
        Assert.Throws<EmailTemplateException>(() => template.Render(new Dictionary<string, object?>()));
    }

    [Fact]
    public void Loops_Are_Limited()
    {
        var template = new ScribanEmailTemplateRenderer().Parse("{{ for i in 1..100000 }}x{{ end }}", EmailTemplateFormat.Text);
        Assert.Throws<EmailTemplateException>(() => template.Render(new Dictionary<string, object?>()));
    }

    [Fact]
    public void A_Long_Template_Is_Complete_And_Too_Long_Values_Are_An_Error()
    {
        var template = new ScribanEmailTemplateRenderer().Parse(new string('x', 1_500_000) + "{{ Name }}</html>", EmailTemplateFormat.Html);
        Assert.EndsWith("xJane</html>", template.Render(new Dictionary<string, object?> { ["Name"] = "Jane" }));
        Assert.Throws<EmailTemplateException>(() => template.Render(new Dictionary<string, object?> { ["Name"] = new string('y', 2_000_000) }));
    }

    [Fact]
    public void Escape_Keeps_Template_Text_As_It_Is()
    {
        var escaped = ScribanEmailTemplateRenderer.Escape("Product {{ DisplayName }}");
        Assert.Equal("<b>Product {{ DisplayName }}</b> Jane",
            Render("<b>" + escaped + "</b> {{ DisplayName }}", EmailTemplateFormat.Html, new() { ["DisplayName"] = "Jane" }));
    }

    [Fact]
    public void Escape_Uses_A_Longer_Block_When_The_Text_Has_The_End_Of_One()
    {
        var text = "a }%} {{ x }} }%%} b";
        Assert.Equal(text, Render(ScribanEmailTemplateRenderer.Escape(text), EmailTemplateFormat.Text, []));
    }

    [Fact]
    public void Escape_Leaves_Text_Without_Braces_Alone()
    {
        Assert.Equal("plain", ScribanEmailTemplateRenderer.Escape("plain"));
        Assert.Equal("", ScribanEmailTemplateRenderer.Escape(null));
    }
}
