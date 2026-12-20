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
}

