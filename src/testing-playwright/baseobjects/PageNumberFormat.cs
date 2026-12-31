namespace Serenity.Testing.Playwright;

/// <summary>The number format of the page an input is in, which may differ from the one of the computer.</summary>
internal static class PageNumberFormat
{
    /// <summary>
    /// Gets the number format of the page of an element from its Serenity.Culture, or the one of the current culture
    /// if the page doesn't have it.
    /// </summary>
    public static async Task<NumberFormatInfo> GetAsync(ILocator element)
    {
        var separators = await element.EvaluateAsync<string[]>(
            "() => { const c = typeof Serenity !== 'undefined' && Serenity.Culture; return [c && c.decimalSeparator || '', c && c.groupSeparator || '']; }");

        var separator = separators[0];
        if (string.IsNullOrEmpty(separator))
            return NumberFormatInfo.CurrentInfo;

        // as the editors do, the group separator is the other one of the dot and the comma when the page has none
        var group = separators[1];
        return new NumberFormatInfo
        {
            NumberDecimalSeparator = separator,
            NumberGroupSeparator = !string.IsNullOrEmpty(group) && group != separator ? group : separator == "." ? "," : "."
        };
    }

    /// <summary>Removes the group separators, also the spaces that some languages use.</summary>
    public static string RemoveGroupSeparators(string text, NumberFormatInfo format)
    {
        return string.Concat(text.Where(x => !char.IsWhiteSpace(x))).Replace(format.NumberGroupSeparator, "");
    }
}
