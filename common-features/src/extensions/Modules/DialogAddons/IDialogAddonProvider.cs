namespace Serenity.Extensions;

/// <summary>
/// Gives the addons of the dialogs of an entity type, e.g. the history tab of the audit log, for the user of a
/// request. Any number of them can be registered, e.g. with
/// <c>services.TryAddEnumerable(ServiceDescriptor.Singleton&lt;IDialogAddonProvider, MyProvider&gt;())</c>.
/// </summary>
public interface IDialogAddonProvider
{
    /// <summary>
    /// Gets the addons of the dialogs of an entity type that the user may see. Only the permitted ones should be
    /// returned, as the client shows what it gets.
    /// </summary>
    /// <param name="entityType">The entity type of the dialog, the row identifier of its row, e.g. "Northwind.Order".</param>
    /// <param name="context">The request context, for the permissions of the user.</param>
    IEnumerable<DialogAddon> GetAddons(string entityType, IRequestContext context);
}
