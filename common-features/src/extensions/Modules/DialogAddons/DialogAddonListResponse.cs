namespace Serenity.Extensions;

/// <summary>
/// The addons of the dialogs of an entity type, in their order.
/// </summary>
public class DialogAddonListResponse : ServiceResponse
{
    /// <summary>
    /// Gets or sets the addons.
    /// </summary>
    public List<DialogAddon> Addons { get; set; } = [];
}
