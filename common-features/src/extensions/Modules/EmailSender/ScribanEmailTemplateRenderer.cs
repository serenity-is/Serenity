using Scriban;

namespace Serenity.Extensions;

/// <summary>
/// The default <see cref="IEmailTemplateRenderer"/>, which reads the templates with Scriban, e.g.
/// <c>Dear {{ DisplayName }},</c> or <c>{{ if Branch == "North" }}...{{ end }}</c>.
/// </summary>
/// <remarks>
/// <para>The values are written HTML encoded in an HTML template, unless they are written with <c>raw</c>, e.g.
/// <c>{{ raw Signature }}</c> or <c>{{ Signature | raw }}</c>.</para>
/// <para>A value the template uses that is not given fails the rendering, so a mistyped name is not sent as an empty
/// text.</para>
/// <para>The templates can't include other files, and their loops and recursions are limited, as they may be written by
/// the users of an application.</para>
/// </remarks>
public class ScribanEmailTemplateRenderer : IEmailTemplateRenderer
{
    /// <summary>A shared instance.</summary>
    public static readonly ScribanEmailTemplateRenderer Default = new();

    /// <inheritdoc/>
    public virtual IEmailTemplate Parse(string source, EmailTemplateFormat format)
    {
        ArgumentNullException.ThrowIfNull(source);

        var template = Template.Parse(source);
        if (template.HasErrors)
            throw new EmailTemplateException("The email template has errors: " +
                string.Join("; ", template.Messages.Select(x => x.ToString())));

        return new ScribanEmailTemplate(template, format);
    }

    /// <summary>
    /// Returns the text in a block that the template reads as it is, e.g. a name of a record that is rendered into the
    /// body of a personalized message, which must not be read as template text even if it has "{{" in it. The text is
    /// not HTML encoded here.
    /// </summary>
    /// <param name="text">The text.</param>
    public static string Escape(string? text)
    {
        if (string.IsNullOrEmpty(text))
            return "";

        if (!text.Contains('{', StringComparison.Ordinal) && !text.Contains('}', StringComparison.Ordinal))
            return text;

        // an escape block of Scriban ends with "}%}", "}%%}" etc., so the one used must not be in the text
        var percents = "%";
        while (text.Contains("}" + percents + "}", StringComparison.Ordinal))
            percents += "%";

        return "{" + percents + "{" + text + "}" + percents + "}";
    }
}
