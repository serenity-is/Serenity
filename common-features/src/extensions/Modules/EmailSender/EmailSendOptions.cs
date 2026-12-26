namespace Serenity.Extensions;

/// <summary>
/// What is known about a message besides itself, for <see cref="IEmailSender.Send(MimeKit.MimeMessage, EmailSendOptions, bool)"/>
/// and <see cref="IEmailQueue.Enqueue(MimeKit.MimeMessage, EmailSendOptions)"/>: how it is sent to several recipients,
/// who they are, what it is about, and how the email queue shows it.
/// </summary>
public class EmailSendOptions
{
    /// <summary>
    /// What the message is for, e.g. "PasswordReset" or "Invoice", which the email queue shows and filters by. Unlike
    /// <see cref="Template"/>, it stays the same when the template of the message changes; see <see cref="EmailPurposes"/>
    /// for the ones of the framework.
    /// </summary>
    public string? Purpose { get; set; }

    /// <summary>
    /// The template the message was rendered from, if any, e.g. the path of a view or the key of an email template, which
    /// the email queue shows.
    /// </summary>
    public string? Template { get; set; }

    /// <summary>
    /// The ID of the message, when what sends it may have to send it again without knowing whether it was sent before, e.g.
    /// after the server stopped. The email queue doesn't add a message with an ID that it has, and a message that is sent
    /// directly has it in its Message-Id, by which many mail servers leave out a second one.
    /// </summary>
    public Guid? Uid { get; set; }

    /// <summary>
    /// Whether the message has something secret in it, e.g. the link of a password reset or a sign-in code, which the
    /// email queue doesn't show as it is.
    /// </summary>
    public bool Sensitive { get; set; }

    /// <summary>
    /// Whether the email queue keeps the message: the cleanup of the old emails and the purge of its page don't remove it.
    /// The settings of the queue can keep the messages of a purpose, whatever this is. A message that is sent directly is
    /// not affected.
    /// </summary>
    public bool Keep { get; set; }

    /// <summary>
    /// How the message is sent to several recipients.
    /// </summary>
    public EmailDeliveryMode DeliveryMode { get; set; }

    /// <summary>
    /// Whether the subject and the text parts of the message are templates that are filled for each recipient, e.g.
    /// <c>Dear {{ DisplayName }}</c>, see <see cref="EmailRecipient.GetTemplateValues"/>. Only a message sent
    /// <see cref="EmailDeliveryMode.Individually"/> can be personalized. Text that is not part of the template itself,
    /// e.g. the name of a record that was rendered into the body, must not be read as template text, see
    /// <see cref="ScribanEmailTemplateRenderer.Escape"/>.
    /// </summary>
    public bool Personalize { get; set; }

    /// <summary>
    /// The recipients, which replace the ones in the headers of the message when given.
    /// </summary>
    public IList<EmailRecipient>? Recipients { get; set; }

    /// <summary>
    /// Called with the message and the error of each recipient that a message sent <see cref="EmailDeliveryMode.Individually"/>
    /// could not be sent to, while others got theirs. When nobody gets it, the error is thrown instead. The email queue, which
    /// sends it later, doesn't call it.
    /// </summary>
    public Action<MimeKit.MimeMessage, Exception>? Failed { get; set; }

    /// <summary>
    /// The records the message is about.
    /// </summary>
    public IList<EmailAssociation>? Associations { get; set; }

    /// <summary>
    /// The UTC time the email queue sends the message at, or null to send it as soon as it can.
    /// </summary>
    public DateTime? ScheduledDate { get; set; }

    /// <summary>
    /// The culture the numbers and dates of the placeholders are formatted in for the recipients without one of their
    /// own, or null for the current culture.
    /// </summary>
    public string? Culture { get; set; }
}
