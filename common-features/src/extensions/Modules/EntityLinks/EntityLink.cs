namespace Serenity.Extensions;

/// <summary>
/// How to open a record that an <see cref="EntityReference"/> refers to: a dialog to open in place, or a page to go to.
/// It may open another record than the one referred to, e.g. the order of an order line.
/// </summary>
[ScriptInclude]
public class EntityLink
{
    /// <summary>
    /// Gets or sets the key of the dialog type to open, the item type of the dialog, e.g. "Northwind.Order", as an entity
    /// grid opens the dialog of an item type.
    /// </summary>
    public string? DialogType { get; set; }

    /// <summary>
    /// Gets or sets the ID of the record that the dialog opens.
    /// </summary>
    public object? DialogId { get; set; }

    /// <summary>
    /// Gets or sets the tab of the dialog to show, if any, e.g. the tab of the lines of an order.
    /// </summary>
    public string? DialogTab { get; set; }

    /// <summary>
    /// Gets or sets the address of a page to go to instead of a dialog, e.g. "~/Northwind/Order#edit/11077".
    /// </summary>
    public string? Url { get; set; }

    /// <summary>
    /// Gets or sets a better title of the record than the label of the reference, e.g. "Order 11077, line 3", if any.
    /// </summary>
    public string? Title { get; set; }
}
