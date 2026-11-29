namespace Serenity.Data;

/// <summary>
/// Gives the languages the translations of <see cref="DataTranslationTable"/> are looked up in: a language, then its
/// fallback languages, e.g. "de-DE" and then "de", without the invariant language.
/// </summary>
public static class DataTranslationLanguages
{
    /// <summary>
    /// Gets a language and its fallback languages, in the order the translations are looked up in.
    /// </summary>
    /// <param name="language">The language, e.g. the name of the current UI culture, or null for none.</param>
    /// <param name="localTextRegistry">The local text registry, for the fallback languages when it implements
    /// <see cref="ILanguageFallbacks"/>, or null for the parent cultures, e.g. "de" for "de-DE".</param>
    public static string[] For(string? language, ILocalTextRegistry? localTextRegistry)
    {
        if (string.IsNullOrEmpty(language) || language == LocalText.InvariantLanguageID)
            return [];

        var fallbacks = localTextRegistry is ILanguageFallbacks languageFallbacks ?
            languageFallbacks.GetLanguageFallbacks(language) : ParentCultures(language);

        return [.. new[] { language }
            .Concat(fallbacks ?? [])
            .Where(x => !string.IsNullOrEmpty(x) && x != LocalText.InvariantLanguageID)
            .Distinct(StringComparer.OrdinalIgnoreCase)];
    }

    private static IEnumerable<string> ParentCultures(string language)
    {
        CultureInfo culture;
        try
        {
            culture = CultureInfo.GetCultureInfo(language);
        }
        catch (CultureNotFoundException)
        {
            yield break;
        }

        for (var parent = culture.Parent; !string.IsNullOrEmpty(parent.Name); parent = parent.Parent)
            yield return parent.Name;
    }

    /// <summary>
    /// Gets the language of the current UI culture and its fallback languages.
    /// </summary>
    /// <param name="localTextRegistry">The local text registry, for the fallback languages, or null for the parent
    /// cultures.</param>
    public static string[] Current(ILocalTextRegistry? localTextRegistry) => For(CultureInfo.CurrentUICulture.Name, localTextRegistry);
}
