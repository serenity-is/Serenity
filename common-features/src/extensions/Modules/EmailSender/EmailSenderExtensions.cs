using MimeKit;

namespace Serenity.Extensions;

/// <summary>
/// Extension methods for <see cref="IEmailSender"/>.
/// </summary>
public static class EmailSenderExtensions
{
    /// <summary>
    /// Sends a simple HTML email with the specified subject, body, and recipient.
    /// </summary>
    /// <param name="emailSender">The email sender.</param>
    /// <param name="subject">The email subject.</param>
    /// <param name="body">The HTML body of the email.</param>
    /// <param name="mailTo">The recipient email address.</param>
    public static void Send(this IEmailSender emailSender, string subject, string body, string mailTo)
    {
        var message = new MimeMessage();
        ArgumentNullException.ThrowIfNull(mailTo);
        message.To.Add(MailboxAddress.Parse(mailTo));
        message.Subject = subject;
        var bodyBuilder = new BodyBuilder
        {
            HtmlBody = body
        };
        message.Body = bodyBuilder.ToMessageBody();
        emailSender.Send(message);
    }

    /// <summary>
    /// Sends a simple HTML email with the specified subject, body, and recipient, with what is known about it, e.g. the
    /// kind of the message and the user it is sent to, see <see cref="EmailSendOptions"/>.
    /// </summary>
    /// <param name="emailSender">The email sender.</param>
    /// <param name="subject">The email subject.</param>
    /// <param name="body">The HTML body of the email.</param>
    /// <param name="mailTo">The recipient email address, unless the options have the recipients.</param>
    /// <param name="options">What is known about the message.</param>
    public static void Send(this IEmailSender emailSender, string subject, string body, string? mailTo, EmailSendOptions options)
    {
        ArgumentNullException.ThrowIfNull(emailSender);
        ArgumentNullException.ThrowIfNull(options);

        var message = new MimeMessage();
        if (!string.IsNullOrEmpty(mailTo))
            message.To.Add(MailboxAddress.Parse(mailTo));
        else if (options.Recipients is not { Count: > 0 })
            throw new ArgumentNullException(nameof(mailTo));

        message.Subject = subject;
        message.Body = new BodyBuilder { HtmlBody = body }.ToMessageBody();
        emailSender.Send(message, options);
    }
}