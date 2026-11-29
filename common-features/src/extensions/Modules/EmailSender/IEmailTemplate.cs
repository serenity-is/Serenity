namespace Serenity.Extensions;

/// <summary>
/// A parsed email template, which is rendered once for each recipient.
/// </summary>
public interface IEmailTemplate
{
    /// <summary>
    /// Renders the template with the values.
    /// </summary>
    /// <param name="values">The values of the placeholders, by name.</param>
    /// <param name="culture">The culture the numbers and dates are formatted in, or null for the invariant culture.</param>
    /// <exception cref="EmailTemplateException">The template uses a value that is not given, or fails.</exception>
    string Render(IReadOnlyDictionary<string, object?> values, CultureInfo? culture = null);
}
