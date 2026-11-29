namespace Serenity.Extensions;

/// <summary>
/// The format of the text an email template renders, which decides whether the values are HTML encoded.
/// </summary>
public enum EmailTemplateFormat
{
    /// <summary>Plain text, e.g. a subject or a plain text part, whose values are written as they are.</summary>
    Text = 0,

    /// <summary>HTML, whose values are HTML encoded unless they are written with <c>raw</c>.</summary>
    Html = 1
}
