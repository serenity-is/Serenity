namespace Serenity.Extensions;

/// <summary>
/// Requests the addons of the dialogs of an entity type.
/// </summary>
public class DialogAddonListRequest : ServiceRequest
{
    /// <summary>
    /// Gets or sets the entity type, e.g. "Northwind.Order".
    /// </summary>
    public string? EntityType { get; set; }
}
