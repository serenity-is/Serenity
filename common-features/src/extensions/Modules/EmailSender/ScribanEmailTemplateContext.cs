using Scriban;
using Scriban.Parsing;

namespace Serenity.Extensions;

/// <summary>
/// The context a template of <see cref="ScribanEmailTemplateRenderer"/> is rendered in, which HTML encodes the values it
/// writes in an HTML template, but not the text of the template itself, nor a value written with <c>raw</c>.
/// </summary>
internal sealed class ScribanEmailTemplateContext(bool html) : TemplateContext
{
    public static object Raw(object? value) => value as ScribanEmailTemplateRawText ?? new ScribanEmailTemplateRawText(value);

    public override TemplateContext Write(SourceSpan span, object? textAsObject)
    {
        if (textAsObject is ScribanEmailTemplateRawText raw)
            return Write(ObjectToString(raw.Value));

        if (!html)
            return base.Write(span, textAsObject);

        return Write(System.Net.WebUtility.HtmlEncode(ObjectToString(textAsObject)));
    }
}
