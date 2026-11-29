namespace Serenity.Extensions;

/// <summary>
/// The header a recipient of a message is in.
/// </summary>
public enum EmailRecipientKind
{
    /// <summary>The To header.</summary>
    To = 0,

    /// <summary>The Cc header.</summary>
    Cc = 1,

    /// <summary>The Bcc header, which the other recipients don't see.</summary>
    Bcc = 2
}
