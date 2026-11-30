namespace Serenity.Extensions;

/// <summary>
/// Something that a feature adds to the dialogs of an entity type: a tab, e.g. the history of the record or a dashboard,
/// or a toolbar button or menu item, e.g. a link to a page with the record in its address. The providers
/// (<see cref="IDialogAddonProvider"/>) give the ones of an entity type for a user, and the client adds them to the
/// dialogs, see <c>DialogAddons.enableAutoRegister</c>.
/// <para>
/// The texts of <see cref="Title"/>, <see cref="Url"/> and <see cref="Options"/> may have placeholders of the fields of
/// the record, e.g. "~/Dashboards/customer?f.Customer={CustomerID}", which the client fills from the record as it is
/// edited, URL-encoded in the address. An addon whose placeholder has no value, e.g. as no customer is chosen yet, is
/// not shown until it has one.
/// </para>
/// </summary>
public class DialogAddon
{
    /// <summary>
    /// Gets or sets the key of the addon, unique in a dialog, e.g. "History", which is the key of its tab.
    /// </summary>
    public string Key { get; set; } = "";

    /// <summary>
    /// Gets or sets where it is placed, one of <see cref="DialogAddonPlacements"/>, a tab by default.
    /// </summary>
    public string Placement { get; set; } = DialogAddonPlacements.Tab;

    /// <summary>
    /// Gets or sets the title of the tab, the button or the menu item, which may be a local text key.
    /// </summary>
    public string? Title { get; set; }

    /// <summary>
    /// Gets or sets the icon, e.g. "fa fa-history".
    /// </summary>
    public string? Icon { get; set; }

    /// <summary>
    /// Gets or sets the hint of a button or a menu item.
    /// </summary>
    public string? Hint { get; set; }

    /// <summary>
    /// Gets or sets the order of the addon among the others, lower first.
    /// </summary>
    public int Order { get; set; }

    /// <summary>
    /// Gets or sets the key of the client component that a tab shows, or that a button or a menu item opens in a dialog,
    /// as it is registered with <c>DialogAddons.registerComponent</c>, e.g. "Serenity.Pro.Extensions.AuditHistory".
    /// </summary>
    public string? Component { get; set; }

    /// <summary>
    /// Gets or sets the address that a button or a menu item opens, instead of a component, e.g.
    /// "~/Northwind/Order?f.Customer={CustomerID}".
    /// </summary>
    public string? Url { get; set; }

    /// <summary>
    /// Gets or sets the target of the address, e.g. "_blank".
    /// </summary>
    public string? Target { get; set; }

    /// <summary>
    /// Gets or sets the key of the tab of the form that a button or a menu item is shown on only, or null for all of them.
    /// </summary>
    public string? VisibleOnTab { get; set; }

    /// <summary>
    /// Gets or sets whether it is shown for a new record too, false by default, as e.g. a history has nothing to show
    /// before the record is saved.
    /// </summary>
    public bool ShowForNew { get; set; }

    /// <summary>
    /// Gets or sets the options of the component.
    /// </summary>
    public Dictionary<string, object?>? Options { get; set; }
}
