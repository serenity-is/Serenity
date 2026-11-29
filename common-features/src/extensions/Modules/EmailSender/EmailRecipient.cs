namespace Serenity.Extensions;

/// <summary>
/// A recipient of a message, with what is known about it besides its address: the user it is, which the email queue
/// keeps to list the emails of a user, and the values the placeholders of a personalized message are filled with, e.g.
/// <c>Dear {{ DisplayName }}</c> or <c>{{ Branch }}</c>.
/// </summary>
/// <param name="Address">The email address.</param>
public record EmailRecipient(string Address)
{
    /// <summary>The name shown next to the address, and the value of the <c>DisplayName</c> placeholder.</summary>
    public string? DisplayName { get; init; }

    /// <summary>The ID of the user the recipient is, if it is one.</summary>
    public object? UserId { get; init; }

    /// <summary>The username of the user the recipient is, if it is one.</summary>
    public string? Username { get; init; }

    /// <summary>The header the recipient is in.</summary>
    public EmailRecipientKind Kind { get; init; } = EmailRecipientKind.To;

    /// <summary>
    /// The culture the numbers and dates of the placeholders are formatted in, e.g. "de-DE", or null for the one of
    /// <see cref="EmailSendOptions.Culture"/>.
    /// </summary>
    public string? Culture { get; init; }

    /// <summary>
    /// Other values for the placeholders of a personalized message, e.g. "Branch". The properties of the recipient
    /// (<c>Address</c>, <c>DisplayName</c>, <c>Username</c>, <c>UserId</c>) win over a value of the same name.
    /// </summary>
    public IDictionary<string, object?>? Values { get; init; }

    /// <summary>
    /// The values the placeholders of a personalized message are filled with for this recipient.
    /// </summary>
    public virtual IReadOnlyDictionary<string, object?> GetTemplateValues()
    {
        var result = new Dictionary<string, object?>(StringComparer.Ordinal);
        if (Values != null)
        {
            foreach (var pair in Values)
                result[pair.Key] = pair.Value;
        }

        result[nameof(Address)] = Address;
        result[nameof(DisplayName)] = DisplayName;
        result[nameof(Username)] = Username;
        result[nameof(UserId)] = UserId;
        return result;
    }
}
