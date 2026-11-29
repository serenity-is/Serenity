using Scriban;
using Scriban.Runtime;
using Scriban.Syntax;

namespace Serenity.Extensions;

/// <summary>
/// A template parsed by <see cref="ScribanEmailTemplateRenderer"/>.
/// </summary>
internal sealed class ScribanEmailTemplate(Template template, EmailTemplateFormat format) : IEmailTemplate
{
    private readonly Template template = template ?? throw new ArgumentNullException(nameof(template));

    public string Render(IReadOnlyDictionary<string, object?> values, CultureInfo? culture = null)
    {
        ArgumentNullException.ThrowIfNull(values);

        var context = new ScribanEmailTemplateContext(format == EmailTemplateFormat.Html)
        {
            StrictVariables = true,
            MemberRenamer = member => member.Name,
            LoopLimit = 1000,
            RecursiveLimit = 20,
            ObjectRecursionLimit = 20,
            LimitToString = 100_000,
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
            return template.Render(context);
        }
        catch (ScriptRuntimeException ex)
        {
            throw new EmailTemplateException("The email template failed: " + ex.OriginalMessage, ex);
        }
    }
}
