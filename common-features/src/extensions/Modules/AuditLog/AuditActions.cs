namespace Serenity.Extensions;

/// <summary>
/// The actions of the audit log, see <see cref="AuditEvent.Action"/>. The events of the accounts use the names of
/// <see cref="AccountEventKind"/>, e.g. "SignedIn", see <see cref="ForAccountEvent"/>.
/// </summary>
public static class AuditActions
{
    /// <summary>A record was created.</summary>
    public const string Insert = "Insert";

    /// <summary>A record was changed.</summary>
    public const string Update = "Update";

    /// <summary>A record was deleted.</summary>
    public const string Delete = "Delete";

    /// <summary>A list or a report was exported.</summary>
    public const string Export = "Export";

    /// <summary>The permissions or the roles of a user or a role were changed.</summary>
    public const string PermissionChange = "PermissionChange";

    /// <summary>
    /// Gets the action of an event of an account, the name of its kind, e.g. "SignedIn".
    /// </summary>
    /// <param name="kind">The kind of the event.</param>
    public static string ForAccountEvent(AccountEventKind kind) => kind.ToString();

    /// <summary>
    /// Gets the kind of the event of an account that an action is, or null when it is not one.
    /// </summary>
    /// <param name="action">The action.</param>
    public static AccountEventKind? ToAccountEvent(string? action) =>
        !string.IsNullOrEmpty(action) && !char.IsDigit(action[0]) &&
        Enum.TryParse<AccountEventKind>(action, ignoreCase: false, out var kind) && Enum.IsDefined(kind) ? kind : null;

    /// <summary>
    /// The actions of the events of the accounts, the names of <see cref="AccountEventKind"/>.
    /// </summary>
    public static IReadOnlyList<string> AccountEvents { get; } =
        [.. Enum.GetValues<AccountEventKind>().Select(ForAccountEvent)];
}
