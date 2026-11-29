namespace Serenity.Extensions;

/// <summary>
/// How a message with several recipients is sent.
/// </summary>
public enum EmailDeliveryMode
{
    /// <summary>
    /// One message to all the recipients, who see each other in the To and Cc headers, as a mail client sends it.
    /// </summary>
    Together = 0,

    /// <summary>
    /// A message of its own for each recipient, whose To header has only that recipient, e.g. for a bulletin or a
    /// notification to many users. Only such a message can be personalized, see <see cref="EmailSendOptions.Personalize"/>.
    /// </summary>
    Individually = 1
}
