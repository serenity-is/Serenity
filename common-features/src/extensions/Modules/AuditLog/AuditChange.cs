namespace Serenity.Extensions;

/// <summary>
/// A change of a field in an <see cref="AuditEvent"/>, of the record of the event, or of a detail record that was saved
/// with it, e.g. a line of an order.
/// </summary>
public class AuditChange
{
    /// <summary>
    /// Gets or sets the type of the detail record that changed, the row identifier of its row, or null for the record of
    /// the event.
    /// </summary>
    public string? EntityType { get; set; }

    /// <summary>
    /// Gets or sets the ID of the detail record that changed, or null for the record of the event.
    /// </summary>
    public string? EntityId { get; set; }

    /// <summary>
    /// Gets or sets a label of the detail record as it was then, e.g. the product of an order line.
    /// </summary>
    public string? EntityLabel { get; set; }

    /// <summary>
    /// Gets or sets what was done to the detail record, <see cref="AuditActions.Insert"/>, <see cref="AuditActions.Update"/>
    /// or <see cref="AuditActions.Delete"/>, or null for the record of the event.
    /// </summary>
    public string? Operation { get; set; }

    /// <summary>
    /// Gets or sets the name of the field, the property name of its row field, or null for a detail record that was
    /// deleted without its fields.
    /// </summary>
    public string? FieldName { get; set; }

    /// <summary>
    /// Gets or sets the value before the change in its invariant text, null when it was empty or is not kept, e.g. of a
    /// password.
    /// </summary>
    public string? OldValue { get; set; }

    /// <summary>
    /// Gets or sets the value after the change in its invariant text, null when it is empty or is not kept.
    /// </summary>
    public string? NewValue { get; set; }

    /// <summary>
    /// Gets or sets the text of the value before the change, as it was then, e.g. the name of the record that an ID of a
    /// foreign key refers to, so that it reads well after that record is renamed or deleted.
    /// </summary>
    public string? OldText { get; set; }

    /// <summary>
    /// Gets or sets the text of the value after the change, as it was then.
    /// </summary>
    public string? NewText { get; set; }
}
