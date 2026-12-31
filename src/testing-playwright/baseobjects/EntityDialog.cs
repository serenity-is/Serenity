namespace Serenity.Testing.Playwright;

public class EntityDialog : PropertyDialog
{
    public virtual async Task ClickSaveButtonAsync()
    {
        await ClickToolButtonAsync("save-and-close-button");
    }

    public virtual async Task ClickCloneButton()
    {
        await ClickToolButtonAsync("clone-button");
    }

    public virtual async Task ClickEditButton()
    {
        await ClickToolButtonAsync("edit-button");
    }

    public virtual async Task ClickDeleteButtonAsync()
    {
        await Element.Page.DisableAnimationsAsync();
        await ClickToolButtonAsync("delete-button");
    }

    public virtual async Task ClickOkButtonset()
    {
        await ClickButtonsetAsync("OK");
    }
    public virtual async Task ClickCancelButtonset()
    {
        await ClickButtonsetAsync("Cancel");
    }

    public virtual async Task ClickToolButtonAsync(string cssClass)
    {
        // a dialog may have the button in its toolbar, in the actions menu of the toolbar, or in its footer, see the
        // buttonPlacement option of the dialogs in corelib
        var toolbar = "#" + IdPrefix + "Toolbar ";
        var selector = toolbar + "." + cssClass + ", .s-dialog-footer-tools ." + cssClass;
        await Element.Locator(selector).First.WaitForAsync(new() { State = WaitForSelectorState.Attached });

        var menuItem = Element.Locator(toolbar + ".actions-menu-button .dropdown-menu ." + cssClass).First;
        var button = Element.Locator(selector).Filter(new() { Visible = true }).First;
        if (!await button.IsVisibleAsync() && await menuItem.CountAsync() > 0)
        {
            await Element.Locator(toolbar + ".actions-menu-button [data-bs-toggle=dropdown]").ClickAsync();
            button = menuItem;
        }
        // where the hint of the hotkey is shown in the footer, the link in it is the button that keeps the dialog open
        var link = Element.Locator(".s-dialog-footer-tools.s-apply-in-hint .s-save-link").Filter(new() { Visible = true }).First;
        if (cssClass == "apply-changes-button" && await link.CountAsync() > 0)
            button = link;
        await button.ClickAsync();

        await this.WaitUntilAjaxRequestsEndAsync();
    }

    public virtual async Task ClickButtonsetAsync(string text)
    {
        var buttons = Element.Locator(".ui-dialog-buttonset").Locator("button");
        await buttons.GetByText(text).ClickAsync();
        await this.WaitUntilAjaxRequestsEndAsync();
    }

    public virtual async Task SwitchToTabAsync(string tab)
    {
        await this.DisableAnimationsAsync();
        await Element.GetByText(tab).ClickAsync();
    }

    public async Task ClickSubToolButtonAsync(string tb, string className)
    {
        var button = Element.Locator("." + tb + " ." + className);
        await button.ClickAsync();
        await Page.WaitForAjaxAsync();
    }
}