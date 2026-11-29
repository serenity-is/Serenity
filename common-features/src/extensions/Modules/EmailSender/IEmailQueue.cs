using MimeKit;

namespace Serenity.Extensions;

/// <summary>
/// Abstraction for an email queue that stores messages to be sent later.
/// </summary>
public interface IEmailQueue
{
    /// <summary>
    /// Enqueues the specified email message.
    /// </summary>
    /// <param name="message">The email message to enqueue.</param>
    void Enqueue(MimeMessage message);

    /// <summary>
    /// Enqueues the specified email message with what is known about it, see <see cref="EmailSendOptions"/>. The default
    /// implementation enqueues the messages of <see cref="EmailPersonalizer.Expand"/> one by one.
    /// </summary>
    /// <param name="message">The email message to enqueue.</param>
    /// <param name="options">What is known about the message.</param>
    void Enqueue(MimeMessage message, EmailSendOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        foreach (var expanded in EmailPersonalizer.Expand(message, options))
            Enqueue(expanded);
    }
}