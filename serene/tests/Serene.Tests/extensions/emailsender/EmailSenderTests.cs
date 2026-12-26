using MimeKit;

namespace Serenity.Extensions;

public class EmailSenderTests
{
    private class CaptureEmailQueue : IEmailQueue
    {
        public MimeMessage? Message { get; private set; }
        public EmailSendOptions? Options { get; private set; }
        public List<MimeMessage> Messages { get; } = [];

        public void Enqueue(MimeMessage message)
        {
            Message = message;
            Messages.Add(message);
        }

        public void Enqueue(MimeMessage message, EmailSendOptions options)
        {
            Message = message;
            Options = options;
        }
    }

    private class PlainEmailQueue : IEmailQueue
    {
        public List<MimeMessage> Messages { get; } = [];

        public void Enqueue(MimeMessage message) => Messages.Add(message);
    }

    [Fact]
    public void Send_With_Options_Gives_The_Options_To_The_Queue()
    {
        var queue = new CaptureEmailQueue();
        var sender = new EmailSender(CreateHost(CreateTempRoot()), Options.Create(new SmtpSettings { AutoUseQueue = true }), queue);
        var message = new MimeMessage();
        message.To.Add(MailboxAddress.Parse("to@example.com"));
        var options = new EmailSendOptions { Purpose = "Test", DeliveryMode = EmailDeliveryMode.Individually };

        sender.Send(message, options);

        Assert.Same(message, queue.Message);
        Assert.Same(options, queue.Options);
    }

    [Fact]
    public void A_Queue_Without_Options_Gets_A_Message_For_Each_Recipient()
    {
        IEmailQueue queue = new PlainEmailQueue();
        var message = new MimeMessage();
        message.To.Add(MailboxAddress.Parse("a@example.com"));
        message.To.Add(MailboxAddress.Parse("b@example.com"));

        queue.Enqueue(message, new EmailSendOptions { DeliveryMode = EmailDeliveryMode.Individually });

        Assert.Equal(["a@example.com", "b@example.com"], ((PlainEmailQueue)queue).Messages.Select(x => x.To.Mailboxes.Single().Address));
    }

    [Fact]
    public void Send_With_Options_Without_Queue_Writes_A_Message_For_Each_Recipient()
    {
        var root = CreateTempRoot();
        var sender = new EmailSender(CreateHost(root), Options.Create(new SmtpSettings()));
        var message = new MimeMessage { Subject = "Hi {{ DisplayName }}" };
        message.Body = new TextPart("plain") { Text = "Body" };

        try
        {
            sender.Send(message, new EmailSendOptions
            {
                DeliveryMode = EmailDeliveryMode.Individually,
                Personalize = true,
                Recipients = [new("a@example.com") { DisplayName = "A" }, new("b@example.com") { DisplayName = "B" }]
            });

            var files = System.IO.Directory.GetFiles(System.IO.Path.Combine(root, "App_Data", "Mail"), "*.eml");
            Assert.Equal(["Hi A", "Hi B"], files.Select(x => MimeMessage.Load(x)).Select(x => x.Subject).Order());
        }
        finally
        {
            if (System.IO.Directory.Exists(root))
                System.IO.Directory.Delete(root, true);
        }
    }

    [Fact]
    public void Send_Without_Queue_Has_The_Uid_In_The_Message_Id()
    {
        var root = CreateTempRoot();
        var sender = new EmailSender(CreateHost(root), Options.Create(new SmtpSettings { From = "App <app@example.com>" }));
        var message = new MimeMessage { Subject = "Hi", Body = new TextPart("plain") { Text = "Body" } };
        message.To.Add(MailboxAddress.Parse("to@example.com"));
        var uid = Guid.NewGuid();

        try
        {
            sender.Send(message, new EmailSendOptions { Uid = uid });

            var file = Assert.Single(System.IO.Directory.GetFiles(System.IO.Path.Combine(root, "App_Data", "Mail"), "*.eml"));
            Assert.Equal(uid.ToString("N") + "@example.com", MimeMessage.Load(file, TestContext.Current.CancellationToken).MessageId);
        }
        finally
        {
            if (System.IO.Directory.Exists(root))
                System.IO.Directory.Delete(root, true);
        }
    }

    private static string CreateTempRoot()
    {
        return System.IO.Path.Combine(System.IO.Path.GetTempPath(),
            "serenity_email_" + Guid.NewGuid().ToString("N"));
    }

    private static MockHostEnvironment CreateHost(string root)
    {
        return new MockHostEnvironment(root);
    }

    [Fact]
    public void Constructor_Throws_For_Null_Arguments()
    {
        var host = CreateHost(CreateTempRoot());
        Assert.Throws<ArgumentNullException>(() =>
            new EmailSender(null!, Options.Create(new SmtpSettings())));
        Assert.Throws<ArgumentNullException>(() =>
            new EmailSender(host, null!));
    }

    [Fact]
    public void Send_Throws_For_Null_Message()
    {
        var sender = new EmailSender(CreateHost(CreateTempRoot()),
            Options.Create(new SmtpSettings()));
        Assert.Throws<ArgumentNullException>(() => sender.Send(null!, false));
    }

    [Fact]
    public void Send_Adds_From_Address_From_Settings_And_Enqueues()
    {
        var queue = new CaptureEmailQueue();
        var settings = new SmtpSettings { From = "from@example.com", AutoUseQueue = true };
        var sender = new EmailSender(CreateHost(CreateTempRoot()), Options.Create(settings), queue);
        var message = new MimeMessage();
        message.To.Add(MailboxAddress.Parse("to@example.com"));

        sender.Send(message, false);

        Assert.Equal("from@example.com", Assert.Single(message.From.Mailboxes).Address);
        Assert.Same(message, queue.Message);
    }

    [Fact]
    public void Send_Writes_Pickup_File_When_No_Host()
    {
        var root = CreateTempRoot();
        var sender = new EmailSender(CreateHost(root), Options.Create(new SmtpSettings()));
        var message = new MimeMessage();
        message.To.Add(MailboxAddress.Parse("to@example.com"));

        try
        {
            sender.Send(message, false);

            var pickupPath = System.IO.Path.Combine(root, "App_Data", "Mail");
            Assert.True(System.IO.Directory.Exists(pickupPath));
            Assert.NotEmpty(System.IO.Directory.GetFiles(pickupPath, "*.eml"));
        }
        finally
        {
            if (System.IO.Directory.Exists(root))
                System.IO.Directory.Delete(root, true);
        }
    }

    [Fact]
    public void Send_Writes_To_Custom_Pickup_Path_When_SkipQueue()
    {
        var root = CreateTempRoot();
        var settings = new SmtpSettings { AutoUseQueue = true, PickupPath = "CustomMail" };
        var sender = new EmailSender(CreateHost(root), Options.Create(settings), new CaptureEmailQueue());
        var message = new MimeMessage();
        message.To.Add(MailboxAddress.Parse("to@example.com"));

        try
        {
            sender.Send(message, skipQueue: true);

            var pickupPath = System.IO.Path.Combine(root, "CustomMail");
            Assert.True(System.IO.Directory.Exists(pickupPath));
            Assert.NotEmpty(System.IO.Directory.GetFiles(pickupPath, "*.eml"));
        }
        finally
        {
            if (System.IO.Directory.Exists(root))
                System.IO.Directory.Delete(root, true);
        }
    }

    private static EmailSender CreateSmtpSender(int port) => new(CreateHost(CreateTempRoot()), Options.Create(new SmtpSettings
    {
        Host = "127.0.0.1",
        Port = port,
        SecureSocket = MailKit.Security.SecureSocketOptions.None,
        From = "app@example.com"
    }));

    private static MimeMessage CreateSmtpMessage(params string[] to)
    {
        var message = new MimeMessage { Subject = "Test", Body = new TextPart("plain") { Text = "Test" } };
        foreach (var address in to)
            message.To.Add(MailboxAddress.Parse(address));
        return message;
    }

    [Fact]
    public void A_Refused_Recipient_Does_Not_Keep_The_Others_From_Getting_Theirs()
    {
        using var server = new TestSmtpServer();
        CreateSmtpSender(server.Port).Send(CreateSmtpMessage("a@example.com", "refused@example.com", "b@example.com"),
            new EmailSendOptions { DeliveryMode = EmailDeliveryMode.Individually });
        Assert.Equal(["a@example.com", "b@example.com"], server.Accepted);
    }

    [Fact]
    public void An_Email_Whose_Recipients_Are_All_Refused_Is_An_Error_But_Not_One_Of_The_Connection()
    {
        using var server = new TestSmtpServer();
        var error = Assert.Throws<MailKit.Net.Smtp.SmtpCommandException>(() => CreateSmtpSender(server.Port).Send(
            CreateSmtpMessage("refused1@example.com", "refused2@example.com"),
            new EmailSendOptions { DeliveryMode = EmailDeliveryMode.Individually }));
        Assert.False(EmailSender.IsConnectionError(error));
    }

    [Fact]
    public void A_Mail_Server_That_Can_Not_Be_Reached_Is_A_Connection_Error()
    {
        int port;
        using (var server = new TestSmtpServer())
            port = server.Port;
        var error = Record.Exception(() => CreateSmtpSender(port).Send(CreateSmtpMessage("a@example.com"), skipQueue: true));
        Assert.True(EmailSender.IsConnectionError(error));
    }

    [Theory]
    [InlineData(true, 1)]
    [InlineData(false, 0)]
    public void The_Old_UseSsl_Setting_Gives_A_Warning(bool useSsl, int warnings)
    {
        var logger = new WarningCounter();
#pragma warning disable CS0618
        _ = new EmailSender(CreateHost(CreateTempRoot()), Options.Create(new SmtpSettings { UseSsl = useSsl }), logger: logger);
#pragma warning restore CS0618
        Assert.Equal(warnings, logger.Warnings);
    }

    private sealed class WarningCounter : Microsoft.Extensions.Logging.ILogger<EmailSender>
    {
        public int Warnings { get; private set; }
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(Microsoft.Extensions.Logging.LogLevel logLevel) => true;
        public void Log<TState>(Microsoft.Extensions.Logging.LogLevel logLevel, Microsoft.Extensions.Logging.EventId eventId,
            TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (logLevel == Microsoft.Extensions.Logging.LogLevel.Warning)
                Warnings++;
        }
    }

    /// <summary>A sender without options that fails for the addresses of a test.</summary>
    private sealed class FailingSender(Func<string, int, Exception?> fail) : IEmailSender
    {
        private readonly Dictionary<string, int> tries = [];

        public List<string> Sent { get; } = [];
        public int Tries => tries.Values.Sum();

        public void Send(MimeMessage message, bool skipQueue = false)
        {
            var address = message.To.Mailboxes.Single().Address;
            tries[address] = tries.GetValueOrDefault(address) + 1;
            if (fail(address, tries[address]) is { } error)
                throw error;
            Sent.Add(address);
        }
    }

    private static List<string> SendIndividually(IEmailSender sender, params string[] to)
    {
        var failed = new List<string>();
        sender.Send(CreateSmtpMessage(to), new EmailSendOptions
        {
            DeliveryMode = EmailDeliveryMode.Individually,
            Failed = (message, error) => failed.Add(message.To.Mailboxes.Single().Address)
        });
        return failed;
    }

    [Fact]
    public void The_Recipients_That_Do_Not_Get_An_Email_Are_Told()
    {
        using var server = new TestSmtpServer();
        Assert.Equal(["refused@example.com"], SendIndividually(CreateSmtpSender(server.Port),
            "a@example.com", "refused@example.com", "b@example.com"));
        Assert.Equal(["a@example.com", "b@example.com"], server.Accepted);
    }

    [Fact]
    public void Any_Error_Of_A_Recipient_Does_Not_Keep_The_Others_From_Getting_Theirs()
    {
        var sender = new FailingSender((address, _) => address[0] == 'x' ? new FormatException() : null);
        Assert.Equal(["x@example.com"], SendIndividually(sender, "x@example.com", "a@example.com", "b@example.com"));
        Assert.Equal(["a@example.com", "b@example.com"], sender.Sent);
    }

    [Fact]
    public void A_Lost_Connection_Is_Tried_Once_More_After_Others_Got_The_Email()
    {
        var sender = new FailingSender((address, tries) => address[0] == 'x' && tries == 1 ? new System.Net.Sockets.SocketException() : null);
        Assert.Empty(SendIndividually(sender, "a@example.com", "x@example.com", "b@example.com"));
        Assert.Equal(["a@example.com", "b@example.com", "x@example.com"], sender.Sent);
    }

    [Fact]
    public void A_Mail_Server_That_Is_Away_Is_Not_Tried_For_Each_Recipient()
    {
        string[] to = [.. Enumerable.Range(0, 20).Select(x => $"a{x}@example.com")];
        var sender = new FailingSender((_, _) => new System.Net.Sockets.SocketException());
        Assert.Throws<System.Net.Sockets.SocketException>(() => SendIndividually(sender, to));
        Assert.Equal(1, sender.Tries);

        // it goes away after the first one, which must not get it again
        sender = new FailingSender((address, _) => address == to[0] ? null : new System.Net.Sockets.SocketException());
        Assert.Equal(to[1..], SendIndividually(sender, to));
        Assert.Equal(3, sender.Tries);
    }
}
