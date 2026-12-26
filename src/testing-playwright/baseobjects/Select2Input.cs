namespace Serenity.Testing.Playwright;

public class Select2Input(ILocator element) : PageObject(element)
{
    /// <summary>Gets the text of the selected item, or the placeholder if there is none.</summary>
    public async Task<string> GetTextValueAsync()
    {
        var id = await Element.GetAttributeAsync("id");
        var chosen = Page.Locator("#s2id_" + id + " .select2-choice .select2-chosen");
        return (await chosen.TextContentAsync())?.Trim();
    }

    /// <summary>
    /// Selects the item with the text, or if there is none, the first item that contains it.
    /// </summary>
    /// <param name="text">The text, null or empty to clear the selection.</param>
    public async Task SetValueByTextAsync(string text)
    {
        var id = await Element.GetAttributeAsync("id");
        var select2 = Element.Page.Locator("#s2id_" + id);

        if (string.IsNullOrEmpty(text))
        {
            var hasValue = await Element.EvaluateAsync<bool>("el => !!el.value");
            if (hasValue)
                await select2.Locator(".select2-search-choice-close").ClickAsync();

            return;
        }

        await select2.Locator("." + "select2-choice").ClickAsync();

        var dropdown = Page.Locator(".select2-drop-active:not(.select2-display-none):not([style*='display: none'])");
        await dropdown.Locator(".select2-input").FillAsync(text);

        await Element.EvaluateAsync("el => typeof jQuery !== 'undefined' ? jQuery(el).triggerHandler('execute-search') : el.dispatchEvent(new Event('execute-search'))");

        await Page.WaitForAjaxAsync();

        await ClickResultAsync(dropdown, text.Trim());
    }

    public async Task<string[]> GetTextValuesAsync()
    {
        var id = await Element.GetAttributeAsync("id");
        var choices = await Page.Locator("#s2id_" + id + " .select2-search-choice").AllTextContentsAsync();
        return [.. choices];
    }

    public async Task SetValuesByTextAsync(string[] texts)
    {
        var id = await Element.GetAttributeAsync("id");
        var select2 = Element.Page.Locator("#s2id_" + id);

        while (true)
        {
            var close = await select2.Locator(".select2-search-choice-close").AllAsync();
            if (close.Count > 0)
                await close[0].ClickAsync();
            else
                break;
        }

        if (texts == null || texts.Length == 0)
            return;

        foreach (var text in texts)
        {
            await select2.Locator(".select2-choices").ClickAsync();

            var dropdown = Page.Locator(".select2-drop-active:not(.select2-display-none):not([style*='display: none'])");
            await select2.Locator(".select2-input").FillAsync(text);

            await Element.EvaluateAsync("el => typeof jQuery !== 'undefined' ? jQuery(el).triggerHandler('execute-search') : el.dispatchEvent(new Event('execute-search'))");

            await Page.WaitForAjaxAsync();

            await ClickResultAsync(dropdown, text.Trim());
        }
    }

    private static async Task ClickResultAsync(ILocator dropdown, string text)
    {
        var results = dropdown.Locator(".select2-result-selectable");
        var containing = results.Filter(new() { HasTextString = text }).First;
        await containing.WaitForAsync();

        var pattern = @"^\s*" + string.Join(@"\s+", text.Split((char[])null, StringSplitOptions.RemoveEmptyEntries)
            .Select(Regex.Escape)) + @"\s*$";

        foreach (var options in new[] { RegexOptions.None, RegexOptions.IgnoreCase })
        {
            var exact = results.Filter(new() { HasTextRegex = new Regex(pattern, options) });
            if (await exact.CountAsync() > 0)
            {
                await exact.First.ClickAsync();
                return;
            }
        }

        await containing.ClickAsync();
    }
}