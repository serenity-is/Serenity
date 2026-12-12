namespace Serenity.Testing.Playwright;

public abstract class DataGrid : PageObject
{
    public DataGrid()
    {
    }

    public virtual ILocator GetQuickSearchBar()
    {
        return GetToolbar().Locator(".s-QuickSearchBar");
    }

    public virtual async Task QuickSearchAsync(string text)
    {
        // the grid may have the query bar of StartSharp in place of its quick search
        var queryInput = GetQuickSearchBar().Locator(".s-grid-query-bar-input");
        var input = GetQuickSearchBar().Locator(".s-QuickSearchInput").Or(queryInput).First;
        await input.WaitForAsync();

        if (await queryInput.CountAsync() > 0)
        {
            await input.FillAsync(text);
            await input.PressAsync("Enter");
            await Page.WaitForAjaxAsync();
        }
        else
            await input.QuickSearchAsync(text);
    }

    public virtual async Task SearchAndClickAsync(string text, bool exact = false)
    {
        await QuickSearchAsync(text);
        await Element.GetByText(text, new() { Exact = exact }).ClickAsync();
        await Page.WaitForAjaxAsync();
    }

    public virtual async Task SearchAndCheckAsync(string text)
    {
        await QuickSearchAsync(text);

        var inputs = Element.Locator(".check-box");
        foreach (var i in await inputs.AllAsync())
        {
            await i.ClickAsync();
        }

        await Page.WaitForAjaxAsync();
    }
    
    public async Task ClickToolButtonAsync(string className)
    {
        var button = GetToolButtonByClass(className);
        await button.ClickAsync();
        await Page.WaitForAjaxAsync();
    }

    public ILocator GetToolbar()
    {
        return Element.Locator(".grid-toolbar");
    }

    /// <summary>
    /// Gets the actions of the header of the page that contains the grid, where a grid page may place some of
    /// its toolbar buttons, e.g. the add button (see pageHeaderPlacement in corelib).
    /// </summary>
    public ILocator GetPageHeaderActions()
    {
        return Element.Locator("xpath=ancestor::section[contains(concat(' ', normalize-space(@class), ' '), ' content ')][1]")
            .Locator(":scope > section.content-header .s-page-actions");
    }

    public ILocator GetToolButtonByClass(string className)
    {
        return GetToolbar().Locator("." + className)
            .Or(GetPageHeaderActions().Locator(".tool-button." + className));
    }

    public ILocator GetToolButtonByAction(string action)
    {
        var selector = ".tool-button[data-action=" + action + "]";
        return GetToolbar().Locator(selector)
            .Or(GetPageHeaderActions().Locator(selector));
    }

    public ILocator GetAddButton()
    {
        return GetToolButtonByAction("add");
    }

    public virtual async Task ClickAddButtonAsync()
    {
        await GetAddButton().ClickAsync();
        await this.WaitUntilAjaxRequestsEndAsync();
    }

    public virtual EntityInfo EntityInfo => new(GetType());
    public EntityInfo BaseEntityInfo => new(GetType().BaseType);
}