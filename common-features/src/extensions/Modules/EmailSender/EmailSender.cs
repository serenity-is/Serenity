using MailKit.Net.Smtp;
using Microsoft.AspNetCore.Hosting;
using MimeKit;
using System.IO;

namespace Serenity.Extensions;

/// <summary>
/// Default implementation of <see cref="IEmailSender"/> that sends emails
/// via SMTP, a pickup folder, or an email queue.
/// </summary>
public class EmailSender(IWebHostEnvironment host, IOptions<SmtpSettings> settings,
    IEmailQueue? emailQueue = null, IEmailTemplateRenderer? templateRenderer = null) : IEmailSender
{
    private readonly IWebHostEnvironment host = host ?? throw new ArgumentNullException(nameof(host));
    private readonly SmtpSettings settings = (settings ?? throw new ArgumentNullException(nameof(settings))).Value;

    /// <summary>
    /// Sends the specified email message, either directly, via the configured
    /// pickup folder, or by enqueuing it when queueing is enabled.
    /// </summary>
    /// <param name="message">The email message to send.</param>
    /// <param name="skipQueue">Whether to bypass the email queue and send directly.</param>
    public void Send(MimeMessage message, bool skipQueue)
    {
        ArgumentNullException.ThrowIfNull(message);

        SetDefaultFrom(message);

        if (!skipQueue && settings.AutoUseQueue && emailQueue != null)
            emailQueue.Enqueue(message);
        else
            SendDirect(message);
    }

    /// <summary>
    /// Sends the specified email message with what is known about it, by enqueuing it when queueing is enabled, which
    /// keeps the options, or else by sending the messages of <see cref="EmailPersonalizer.Expand"/> directly.
    /// </summary>
    /// <param name="message">The email message to send.</param>
    /// <param name="options">What is known about the message.</param>
    /// <param name="skipQueue">Whether to bypass the email queue and send directly.</param>
    public void Send(MimeMessage message, EmailSendOptions options, bool skipQueue = false)
    {
        ArgumentNullException.ThrowIfNull(message);
        ArgumentNullException.ThrowIfNull(options);

        SetDefaultFrom(message);

        if (!skipQueue && settings.AutoUseQueue && emailQueue != null)
        {
            emailQueue.Enqueue(message, options);
            return;
        }

        var expandedMessages = EmailPersonalizer.Expand(message, options, templateRenderer);
        if (options.Uid is { } uid && expandedMessages.Count == 1)
            expandedMessages[0].MessageId = uid.ToString("N") + "@" +
                (expandedMessages[0].From.Mailboxes.FirstOrDefault()?.Domain.TrimToNull() ?? "localhost");

        foreach (var expanded in expandedMessages)
            SendDirect(expanded);
    }

    private void SetDefaultFrom(MimeMessage message)
    {
        if (message.From.Count == 0 && !string.IsNullOrEmpty(settings.From))
            message.From.Add(MailboxAddress.Parse(settings.From));
    }

    private void SendDirect(MimeMessage message)
    {
        if (!string.IsNullOrEmpty(settings.Host))
        {
            using var client = new SmtpClient();
            client.Connect(settings.Host, settings.Port, settings.SecureSocket);
            if (!string.IsNullOrEmpty(settings.Username))
                client.Authenticate(settings.Username, settings.Password ?? "");

            client.Send(new MailKit.SendRequest(message));
            client.Disconnect(true);
        }
        else
        {
            var pickupPath = string.IsNullOrEmpty(settings.PickupPath) ?
                Path.Combine(host.ContentRootPath, "App_Data", "Mail") :
                Path.Combine(host.ContentRootPath, settings.PickupPath);
            if (!Directory.Exists(pickupPath))
                Directory.CreateDirectory(pickupPath);
            message.WriteTo(Path.Combine(pickupPath, DateTime.Now.ToString("yyyyMMdd_HHmmss_fff",
                CultureInfo.InvariantCulture) + "_" + Guid.NewGuid().ToString("N")[..6] + ".eml"));
        }
    }
}
