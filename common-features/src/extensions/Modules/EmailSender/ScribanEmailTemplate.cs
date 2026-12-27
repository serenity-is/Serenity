using Scriban;
using Scriban.Runtime;
using Scriban.Syntax;

namespace Serenity.Extensions;

/// <summary>
/// A template parsed by <see cref="ScribanEmailTemplateRenderer"/>.
/// </summary>
internal sealed class ScribanEmailTemplate(Template template, EmailTemplateFormat format) : IEmailTemplate
{
    /// <summary>The most characters that the values can add to the text of a template.</summary>
    internal const int MaxValuesLength = 1_000_000;

    private readonly Template template = template ?? throw new ArgumentNullException(nameof(template));

    public string Render(IReadOnlyDictionary<string, object?> values, CultureInfo? culture = null)
    {
        ArgumentNullException.ThrowIfNull(values);

        // it is for all of the output, with the text of the template
        var limit = MaxValuesLength + (template.Page?.Span.Length ?? 0);
        var context = new ScribanEmailTemplateContext(format == EmailTemplateFormat.Html)
        {
            StrictVariables = true,
            MemberRenamer = member => member.Name,
            LoopLimit = 1000,
            RecursiveLimit = 20,
            ObjectRecursionLimit = 20,
            LimitToString = limit,
            TemplateLoader = null
        };

        var functions = new ScriptObject();
        functions.Import("raw", new Func<object?, object>(ScribanEmailTemplateContext.Raw));
        context.PushGlobal(functions);

        var globals = new ScriptObject();
        foreach (var pair in values)
            globals[pair.Key] = pair.Value;
        context.PushGlobal(globals);

        context.PushCulture(culture ?? CultureInfo.InvariantCulture);
        try
        {
            var result = template.Render(context);
            // the rest is left out without an error
            return result.Length < limit ? result : throw new EmailTemplateException(string.Create(CultureInfo.InvariantCulture,
                $"The result of the email template is too long, its values can have at most {MaxValuesLength} characters."));
        }
        catch (ScriptRuntimeException ex)
        {
            throw new EmailTemplateException("The email template failed: " + ex.OriginalMessage, ex);
        }
    }
}
