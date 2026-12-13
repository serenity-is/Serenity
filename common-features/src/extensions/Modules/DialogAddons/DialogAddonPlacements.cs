namespace Serenity.Extensions;

/// <summary>
/// Where a <see cref="DialogAddon"/> is placed in an entity dialog, the values of its <see cref="DialogAddon.Placement"/>,
/// which are the ones of DialogAddonPlacement of the client.
/// </summary>
public static class DialogAddonPlacements
{
    /// <summary>
    /// A tab after the tabs of the form, or of the template of the dialog, e.g. the history of the record. In a dialog
    /// without tabs, it is a toolbar button that opens it in a dialog.
    /// </summary>
    public const string Tab = "tab";

    /// <summary>
    /// A button of the toolbar, e.g. a link to a page.
    /// </summary>
    public const string Button = "button";

    /// <summary>
    /// An item of a menu of the toolbar, which collects the menu items of a dialog.
    /// </summary>
    public const string Menu = "menu";
}
