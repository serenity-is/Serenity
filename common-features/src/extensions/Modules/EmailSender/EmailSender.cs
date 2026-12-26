using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.AspNetCore.Hosting;
using MimeKit;
using System.IO;

namespace Serenity.Extensions;

/// <summary>
/// Default implementation of <see cref="IEmailSender"/> that sends emails
/// via SMTP, a pickup folder, or an email queue.
/// </summary>
public class EmailSender(IWebHostEnvironment host, IOptions<SmtpSettings> settings,
    IEmailQueue? emailQueue = null, IEmailTemplateRenderer? templateRenderer = null,
    ILogger<EmailSender>? logger = null) : IEmailSender
{
    private readonly IWebHostEnvironment host = host ?? throw new ArgumentNullException(nameof(host));
    private readonly SmtpSettings settings = CheckSettings((settings ?? throw new ArgumentNullException(nameof(settings))).Value, logger);

    /// <summary>
    /// How long the email queue gives a send, which is less than it holds an email, as another server sends it after that.
    /// </summary>
    private static readonly TimeSpan QueueSendTime = TimeSpan.FromMinutes(4);

    private const string ConnectionErrorKey = "Serenity.EmailSender.ConnectionError";

    /// <summary>
    /// Gets whether an error of a send is one of the mail server and not of the email, e.g. as it can't be reached, or refuses
    /// the username and password, so that another email would fail too.
    /// </summary>
    /// <param name="exception">The error.</param>
    public static bool IsConnectionError(Exception? exception)
    {
        return exception is System.Net.Sockets.SocketException or AuthenticationException or SslHandshakeException ||
            exception?.Data.Contains(ConnectionErrorKey) == true;
    }

    private static SmtpSettings CheckSettings(SmtpSettings settings, ILogger? logger)
    {
#pragma warning disable CS0618 // it is only read to tell that it does nothing
        if (settings.UseSsl && settings.SecureSocket == SecureSocketOptions.Auto)
            logger?.LogWarning("The setting SmtpSettings:UseSsl does nothing. Use SmtpSettings:SecureSocket, e.g. StartTls for " +
                "port 587 or SslOnConnect for port 465, as the default, Auto, may send without encryption.");
#pragma warning restore CS0618
        return settings;
    }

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
            SendDirect(message, skipQueue);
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

        Exception? refused = null;
        var sent = 0;
        foreach (var expanded in expandedMessages)
        {
            try
            {
                SendDirect(expanded, skipQueue);
                sent++;
            }
            catch (SmtpCommandException ex) when (expandedMessages.Count > 1 && ex.ErrorCode == SmtpErrorCode.RecipientNotAccepted)
            {
                // the others should get theirs
                logger?.LogError(ex, "The mail server refused the recipient of an email");
                refused ??= ex;
            }
        }

        if (sent == 0 && refused != null)
            System.Runtime.ExceptionServices.ExceptionDispatchInfo.Throw(refused);
    }

    private void SetDefaultFrom(MimeMessage message)
    {
        if (message.From.Count == 0 && !string.IsNullOrEmpty(settings.From))
            message.From.Add(MailboxAddress.Parse(settings.From));
    }

    private void SendDirect(MimeMessage message, bool fromQueue)
    {
        if (!string.IsNullOrEmpty(settings.Host))
        {
            using var client = new SmtpClient();
            using var timeout = fromQueue ? new CancellationTokenSource(QueueSendTime) : null;
            var cancellationToken = timeout?.Token ?? default;
            try
            {
                client.Connect(settings.Host, settings.Port, settings.SecureSocket, cancellationToken);
                if (!string.IsNullOrEmpty(settings.Username))
                    client.Authenticate(settings.Username, settings.Password ?? "", cancellationToken);
            }
            catch (Exception ex)
            {
                ex.Data[ConnectionErrorKey] = true;
                throw;
            }

            client.Send(new MailKit.SendRequest(message), cancellationToken);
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
