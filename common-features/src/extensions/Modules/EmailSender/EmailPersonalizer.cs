using MimeKit;
using MimeKit.Utils;
using System.IO;

namespace Serenity.Extensions;

/// <summary>
/// Makes the messages that are sent for a message with <see cref="EmailSendOptions"/>: one with the recipients of the
/// options, or one for each recipient, filled with its values when the message is personalized. The templates of the
/// message are parsed once, so a bulletin to many recipients is parsed only once.
/// </summary>
public class EmailPersonalizer
{
    private readonly byte[] source;
    private readonly IEmailTemplate? subject;
    private readonly Dictionary<int, IEmailTemplate> parts = [];

    private static readonly ParserOptions loadOptions = new() { MaxHeaderLength = 64 * 1024 * 1024 };

    /// <summary>
    /// Creates an instance for a message, which is copied, so it may be changed later.
    /// </summary>
    /// <param name="message">The message.</param>
    /// <param name="personalize">Whether the subject and the text parts of the message are templates.</param>
    /// <param name="renderer">The renderer of the templates, or null for the default one.</param>
    /// <exception cref="EmailTemplateException">A template of the message has errors.</exception>
    public EmailPersonalizer(MimeMessage message, bool personalize, IEmailTemplateRenderer? renderer = null)
    {
        ArgumentNullException.ThrowIfNull(message);

        using (var ms = new MemoryStream())
        {
            message.WriteTo(ms);
            source = ms.ToArray();
        }

        Personalize = personalize;
        if (!personalize)
            return;

        renderer ??= ScribanEmailTemplateRenderer.Default;
        subject = renderer.Parse(message.Subject ?? "", EmailTemplateFormat.Text);
        var index = 0;
        foreach (var part in GetTextParts(message))
        {
            parts[index++] = renderer.Parse(part.Text ?? "",
                part.IsHtml ? EmailTemplateFormat.Html : EmailTemplateFormat.Text);
        }
    }

    /// <summary>Whether the subject and the text parts of the message are templates.</summary>
    public bool Personalize { get; }

    /// <summary>
    /// A copy of the message to the recipients, in their headers, e.g. for a message sent
    /// <see cref="EmailDeliveryMode.Together"/>. It is not personalized.
    /// </summary>
    /// <param name="recipients">The recipients.</param>
    public MimeMessage CreateForAll(IEnumerable<EmailRecipient> recipients)
    {
        ArgumentNullException.ThrowIfNull(recipients);

        var message = Copy();
        SetRecipients(message, recipients);
        return message;
    }

    /// <summary>
    /// A copy of the message to one recipient, in its To header, with a Message-ID of its own, filled with the values of
    /// the recipient when the message is personalized.
    /// </summary>
    /// <param name="recipient">The recipient.</param>
    /// <param name="culture">The culture the numbers and dates are formatted in when the recipient has none, or null for
    /// the current culture.</param>
    /// <exception cref="EmailTemplateException">A template uses a value the recipient doesn't have.</exception>
    public MimeMessage CreateFor(EmailRecipient recipient, string? culture = null)
    {
        ArgumentNullException.ThrowIfNull(recipient);

        var message = Copy();
        SetRecipients(message, [recipient with { Kind = EmailRecipientKind.To }]);
        message.MessageId = MimeUtils.GenerateMessageId();
        if (!Personalize)
            return message;

        var values = recipient.GetTemplateValues();
        var cultureInfo = GetCulture(recipient.Culture ?? culture);
        message.Subject = subject!.Render(values, cultureInfo);
        var index = 0;
        foreach (var part in GetTextParts(message))
        {
            if (parts.TryGetValue(index++, out var template))
                part.Text = template.Render(values, cultureInfo);
        }

        return message;
    }

    /// <summary>
    /// A copy of the message as it is, with its own headers.
    /// </summary>
    public MimeMessage Copy()
    {
        using var ms = new MemoryStream(source, writable: false);
        return Load(ms);
    }

    /// <summary>
    /// Reads a message that was written before, whatever the length of its headers is. MimeKit refuses one that is longer than
    /// 32 KB otherwise, which the recipients of a message to some hundred addresses are.
    /// </summary>
    /// <param name="stream">The stream of the message.</param>
    public static MimeMessage Load(Stream stream)
    {
        ArgumentNullException.ThrowIfNull(stream);
        return MimeMessage.Load(loadOptions, stream);
    }

    private static IEnumerable<TextPart> GetTextParts(MimeMessage message)
    {
        return message.BodyParts.OfType<TextPart>().Where(x => !x.IsAttachment);
    }

    private static CultureInfo GetCulture(string? name)
    {
        if (string.IsNullOrEmpty(name))
            return CultureInfo.CurrentCulture;

        try
        {
            return CultureInfo.GetCultureInfo(name);
        }
        catch (System.Globalization.CultureNotFoundException)
        {
            return CultureInfo.CurrentCulture;
        }
    }

    /// <summary>
    /// The recipients of a message: the ones of the options when given, or the ones in its To, Cc and Bcc headers.
    /// </summary>
    /// <param name="message">The message.</param>
    /// <param name="options">The options, or null.</param>
    public static List<EmailRecipient> GetRecipients(MimeMessage message, EmailSendOptions? options = null)
    {
        ArgumentNullException.ThrowIfNull(message);

        if (options?.Recipients is { Count: > 0 } given)
            return [.. given];

        var result = new List<EmailRecipient>();
        void add(InternetAddressList list, EmailRecipientKind kind)
        {
            foreach (var mailbox in list.Mailboxes)
                result.Add(new EmailRecipient(mailbox.Address) { DisplayName = mailbox.Name.TrimToNull(), Kind = kind });
        }

        add(message.To, EmailRecipientKind.To);
        add(message.Cc, EmailRecipientKind.Cc);
        add(message.Bcc, EmailRecipientKind.Bcc);
        return result;
    }

    /// <summary>
    /// Replaces the To, Cc and Bcc headers of a message with the recipients.
    /// </summary>
    /// <param name="message">The message.</param>
    /// <param name="recipients">The recipients.</param>
    public static void SetRecipients(MimeMessage message, IEnumerable<EmailRecipient> recipients)
    {
        ArgumentNullException.ThrowIfNull(message);
        ArgumentNullException.ThrowIfNull(recipients);

        message.To.Clear();
        message.Cc.Clear();
        message.Bcc.Clear();
        foreach (var recipient in recipients)
        {
            var mailbox = new MailboxAddress(recipient.DisplayName ?? "", recipient.Address);
            (recipient.Kind switch
            {
                EmailRecipientKind.Cc => message.Cc,
                EmailRecipientKind.Bcc => message.Bcc,
                _ => message.To
            }).Add(mailbox);
        }
    }

    /// <summary>
    /// Throws if the options can't be used together, e.g. a personalized message that is not sent
    /// <see cref="EmailDeliveryMode.Individually"/>, which would send one recipient's values to all.
    /// </summary>
    /// <param name="options">The options.</param>
    public static void Validate(EmailSendOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        if (options.Personalize && options.DeliveryMode != EmailDeliveryMode.Individually)
            throw new InvalidOperationException("Only a message that is sent individually can be personalized.");
    }

    /// <summary>
    /// The messages that are sent for a message with the options: one to all the recipients, or one for each recipient.
    /// </summary>
    /// <param name="message">The message.</param>
    /// <param name="options">The options.</param>
    /// <param name="renderer">The renderer of the templates, or null for the default one.</param>
    public static List<MimeMessage> Expand(MimeMessage message, EmailSendOptions options, IEmailTemplateRenderer? renderer = null)
    {
        ArgumentNullException.ThrowIfNull(message);
        Validate(options);

        var recipients = GetRecipients(message, options);
        if (options.DeliveryMode != EmailDeliveryMode.Individually)
        {
            if (options.Recipients is not { Count: > 0 })
                return [message];

            SetRecipients(message, recipients);
            return [message];
        }

        var personalizer = new EmailPersonalizer(message, options.Personalize, renderer);
        // all are rendered before any is sent, so a template that fails for one recipient sends to none
        return [.. recipients.Select(x => personalizer.CreateFor(x, options.Culture))];
    }
}
