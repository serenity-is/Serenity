using MimeKit;

namespace Serenity.Extensions;

/// <summary>
/// Abstraction for sending email messages.
/// </summary>
public interface IEmailSender
{
    /// <summary>
    /// Sends the specified email message.
    /// </summary>
    /// <param name="message">The email message to send.</param>
    /// <param name="skipQueue">Whether to bypass the email queue and send directly.</param>
    void Send(MimeMessage message, bool skipQueue = false);

    /// <summary>
    /// Sends the specified email message with what is known about it, e.g. to each recipient individually, see
    /// <see cref="EmailSendOptions"/>. The default implementation sends the messages of
    /// <see cref="EmailPersonalizer.Expand"/> one by one, and only throws an error when none could be sent.
    /// </summary>
    /// <param name="message">The email message to send.</param>
    /// <param name="options">What is known about the message.</param>
    /// <param name="skipQueue">Whether to bypass the email queue and send directly.</param>
    void Send(MimeMessage message, EmailSendOptions options, bool skipQueue = false)
    {
        ArgumentNullException.ThrowIfNull(options);

        EmailSender.SendAll(EmailPersonalizer.Expand(message, options), x => Send(x, skipQueue), options, logger: null);
    }
}