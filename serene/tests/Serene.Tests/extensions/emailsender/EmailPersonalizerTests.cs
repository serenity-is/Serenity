using MimeKit;

namespace Serenity.Extensions;

public class EmailPersonalizerTests
{
    private static MimeMessage CreateMessage(string subject = "Hello", string html = "<p>Body</p>", string? text = null)
    {
        var message = new MimeMessage { Subject = subject };
        message.From.Add(MailboxAddress.Parse("from@example.com"));
        message.To.Add(MailboxAddress.Parse("one@example.com"));
        message.To.Add(MailboxAddress.Parse("two@example.com"));
        message.Body = new BodyBuilder { HtmlBody = html, TextBody = text }.ToMessageBody();
        return message;
    }

    [Fact]
    public void GetRecipients_Reads_The_Headers_When_The_Options_Have_None()
    {
        var message = CreateMessage();
        message.Cc.Add(new MailboxAddress("Carl", "carl@example.com"));
        message.Bcc.Add(MailboxAddress.Parse("hidden@example.com"));

        var recipients = EmailPersonalizer.GetRecipients(message);

        Assert.Equal(["one@example.com", "two@example.com", "carl@example.com", "hidden@example.com"], recipients.Select(x => x.Address));
        Assert.Equal([EmailRecipientKind.To, EmailRecipientKind.To, EmailRecipientKind.Cc, EmailRecipientKind.Bcc], recipients.Select(x => x.Kind));
        Assert.Equal("Carl", recipients[2].DisplayName);
    }

    [Fact]
    public void GetRecipients_Prefers_The_Options()
    {
        var recipients = EmailPersonalizer.GetRecipients(CreateMessage(), new EmailSendOptions { Recipients = [new("x@example.com")] });
        Assert.Equal("x@example.com", Assert.Single(recipients).Address);
    }

    [Fact]
    public void Expand_Together_Sends_One_Message_With_The_Recipients_Of_The_Options()
    {
        var messages = EmailPersonalizer.Expand(CreateMessage(), new EmailSendOptions
        {
            Recipients = [new("a@example.com") { DisplayName = "A" }, new("b@example.com") { Kind = EmailRecipientKind.Cc }]
        });

        var message = Assert.Single(messages);
        Assert.Equal("a@example.com", Assert.Single(message.To.Mailboxes).Address);
        Assert.Equal("A", message.To.Mailboxes.Single().Name);
        Assert.Equal("b@example.com", Assert.Single(message.Cc.Mailboxes).Address);
    }

    [Fact]
    public void Expand_Individually_Sends_A_Message_To_Each_Recipient_Alone()
    {
        var source = CreateMessage();
        source.Cc.Add(MailboxAddress.Parse("cc@example.com"));

        var messages = EmailPersonalizer.Expand(source, new EmailSendOptions { DeliveryMode = EmailDeliveryMode.Individually });

        Assert.Equal(3, messages.Count);
        foreach (var message in messages)
        {
            Assert.Single(message.To.Mailboxes);
            Assert.Empty(message.Cc);
            Assert.Empty(message.Bcc);
        }
        Assert.Equal(["one@example.com", "two@example.com", "cc@example.com"], messages.Select(x => x.To.Mailboxes.Single().Address));
        Assert.Equal(3, messages.Select(x => x.MessageId).Distinct().Count());
    }

    [Fact]
    public void Expand_Personalized_Fills_Subject_Html_And_Text_For_Each_Recipient()
    {
        var source = CreateMessage("News for {{ DisplayName }}", "<p>Dear {{ DisplayName }}, {{ Branch }}</p>", "Dear {{ DisplayName }}");

        var messages = EmailPersonalizer.Expand(source, new EmailSendOptions
        {
            DeliveryMode = EmailDeliveryMode.Individually,
            Personalize = true,
            Recipients =
            [
                new("jane@example.com") { DisplayName = "Jane", Values = new Dictionary<string, object?> { ["Branch"] = "North" } },
                new("tom@example.com") { DisplayName = "Tom & Co", Values = new Dictionary<string, object?> { ["Branch"] = "South" } }
            ]
        });

        Assert.Equal(["News for Jane", "News for Tom & Co"], messages.Select(x => x.Subject));
        Assert.Equal("<p>Dear Jane, North</p>", messages[0].HtmlBody);
        Assert.Equal("<p>Dear Tom &amp; Co, South</p>", messages[1].HtmlBody);
        Assert.Equal("Dear Tom & Co", messages[1].TextBody);
    }

    [Fact]
    public void Expand_Not_Personalized_Leaves_Template_Text_Alone()
    {
        var messages = EmailPersonalizer.Expand(CreateMessage("{{ x }}", "<p>{{ y }}</p>"),
            new EmailSendOptions { DeliveryMode = EmailDeliveryMode.Individually });

        Assert.All(messages, x => Assert.Equal("{{ x }}", x.Subject));
        Assert.All(messages, x => Assert.Equal("<p>{{ y }}</p>", x.HtmlBody?.TrimEnd()));
    }

    [Fact]
    public void Expand_Personalized_Together_Throws()
    {
        Assert.Throws<InvalidOperationException>(() => EmailPersonalizer.Expand(CreateMessage(),
            new EmailSendOptions { Personalize = true }));
    }

    [Fact]
    public void Expand_Fails_Before_Any_Message_When_A_Recipient_Lacks_A_Value()
    {
        Assert.Throws<EmailTemplateException>(() => EmailPersonalizer.Expand(CreateMessage(html: "<p>{{ Branch }}</p>"),
            new EmailSendOptions
            {
                DeliveryMode = EmailDeliveryMode.Individually,
                Personalize = true,
                Recipients = [new("a@example.com") { Values = new Dictionary<string, object?> { ["Branch"] = "N" } }, new("b@example.com")]
            }));
    }

    [Fact]
    public void The_Properties_Of_The_Recipient_Win_Over_Values_Of_The_Same_Name()
    {
        var values = new EmailRecipient("a@example.com")
        {
            DisplayName = "Real",
            Values = new Dictionary<string, object?> { ["DisplayName"] = "Fake", ["Other"] = 1 }
        }.GetTemplateValues();

        Assert.Equal("Real", values["DisplayName"]);
        Assert.Equal(1, values["Other"]);
    }

    [Fact]
    public void Attachments_Are_Not_Rendered()
    {
        var builder = new BodyBuilder { HtmlBody = "<p>{{ DisplayName }}</p>" };
        builder.Attachments.Add("data.txt", System.Text.Encoding.UTF8.GetBytes("{{ nothing }}"), new ContentType("text", "plain"));
        var source = new MimeMessage { Subject = "S", Body = builder.ToMessageBody() };
        source.To.Add(MailboxAddress.Parse("a@example.com"));

        var message = Assert.Single(EmailPersonalizer.Expand(source, new EmailSendOptions
        {
            DeliveryMode = EmailDeliveryMode.Individually,
            Personalize = true,
            Recipients = [new("a@example.com") { DisplayName = "Jane" }]
        }));

        Assert.Equal("<p>Jane</p>", message.HtmlBody);
        var attachment = Assert.IsType<MimePart>(Assert.Single(message.Attachments), exactMatch: false);
        using var ms = new System.IO.MemoryStream();
        attachment.Content.DecodeTo(ms, TestContext.Current.CancellationToken);
        Assert.Equal("{{ nothing }}", System.Text.Encoding.UTF8.GetString(ms.ToArray()));
    }
}
