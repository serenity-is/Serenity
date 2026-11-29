namespace Serenity.Extensions;

/// <summary>
/// Parses the templates of personalized emails, see <see cref="EmailSendOptions.Personalize"/>.
/// </summary>
public interface IEmailTemplateRenderer
{
    /// <summary>
    /// Parses a template.
    /// </summary>
    /// <param name="source">The text of the template.</param>
    /// <param name="format">The format of the text, which decides whether the values are HTML encoded.</param>
    /// <exception cref="EmailTemplateException">The template has errors.</exception>
    IEmailTemplate Parse(string source, EmailTemplateFormat format);
}
