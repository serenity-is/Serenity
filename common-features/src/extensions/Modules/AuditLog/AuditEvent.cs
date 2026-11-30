namespace Serenity.Extensions;

/// <summary>
/// An entry of the audit log: something a user did, e.g. saved a record, signed in or exported a list, with the record it
/// was done to and the changes of its fields. See <see cref="IAuditLog"/>.
/// </summary>
public class AuditEvent
{
    /// <summary>
    /// Gets or sets when it happened, in UTC. The time of writing is used when it is not set.
    /// </summary>
    public DateTime Time { get; set; }

    /// <summary>
    /// Gets or sets what was done, one of <see cref="AuditActions"/>, e.g. <see cref="AuditActions.Update"/>, or a code of
    /// the application's own.
    /// </summary>
    public string Action { get; set; } = "";

    /// <summary>
    /// Gets or sets whether it failed, e.g. a sign-in with a wrong password.
    /// </summary>
    public bool Failed { get; set; }

    /// <summary>
    /// Gets or sets the ID of the user who did it, in its invariant text. The user of the current request is used when it,
    /// and <see cref="Username"/>, are not set.
    /// </summary>
    public string? UserId { get; set; }

    /// <summary>
    /// Gets or sets the username of the user who did it, kept as it was then.
    /// </summary>
    public string? Username { get; set; }

    /// <summary>
    /// Gets or sets the display name of the user who did it, kept as it was then.
    /// </summary>
    public string? DisplayName { get; set; }

    /// <summary>
    /// Gets or sets the type of the record it was done to, the row identifier of its row, e.g. "Northwind.Order".
    /// </summary>
    public string? EntityType { get; set; }

    /// <summary>
    /// Gets or sets the ID of the record it was done to, in its invariant text.
    /// </summary>
    public string? EntityId { get; set; }

    /// <summary>
    /// Gets or sets a label of the record as it was then, e.g. its name, so that it reads well after the record is renamed
    /// or deleted.
    /// </summary>
    public string? EntityLabel { get; set; }

    /// <summary>
    /// Gets or sets how it was done, e.g. "Password" or "Microsoft" for a sign-in, or "xlsx" for an export.
    /// </summary>
    public string? Method { get; set; }

    /// <summary>
    /// Gets or sets why it was done or why it failed, e.g. the reason a sign-in failed, or a note of the user.
    /// </summary>
    public string? Reason { get; set; }

    /// <summary>
    /// Gets or sets the IP address it came from. The address of the current request is used when it is not set.
    /// </summary>
    public string? IPAddress { get; set; }

    /// <summary>
    /// Gets or sets the user agent it came from. The user agent of the current request is used when it is not set.
    /// </summary>
    public string? UserAgent { get; set; }

    /// <summary>
    /// Gets or sets the ID of the request it was done in, which relates the events of a request. The identifier of the
    /// current request is used when it is not set.
    /// </summary>
    public string? RequestId { get; set; }

    /// <summary>
    /// Gets or sets more about it as JSON, e.g. the number of rows of an export.
    /// </summary>
    public string? Data { get; set; }

    /// <summary>
    /// Gets or sets the changes of the fields, of the record or of the detail records saved with it.
    /// </summary>
    public List<AuditChange> Changes { get; set; } = [];
}
