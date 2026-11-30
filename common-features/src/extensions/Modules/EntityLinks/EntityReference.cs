namespace Serenity.Extensions;

/// <summary>
/// A reference to a record by its type and ID, e.g. the record of an entry of the audit log, which
/// <see cref="IEntityLinkResolver"/> turns into a link that opens it.
/// </summary>
/// <param name="EntityType">The type of the record, the row identifier of its row, e.g. "Northwind.Order".</param>
/// <param name="EntityId">The ID of the record, in its invariant text.</param>
/// <param name="Label">A label of the record, if known, e.g. its name.</param>
public sealed record EntityReference(string EntityType, string? EntityId, string? Label = null);
