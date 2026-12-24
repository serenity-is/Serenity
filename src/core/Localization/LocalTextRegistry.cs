namespace Serenity.Localization;

/// <summary>
/// The default <see cref="ILocalTextRegistry"/> implementation.
/// </summary>
/// <seealso cref="ILocalTextRegistry" />
/// <seealso cref="IRemoveAll" />
/// <remarks>
/// This implementation also supports a "pending approval" mode. If your site needs some moderator
/// approval before translations are published, you may put your site into this mode when
/// some moderator is using the site by registering an ILocalTextContext provider. Thus,
/// moderators can see unapproved texts while they are logged in to the site.
/// </remarks>
public class LocalTextRegistry : ILocalTextRegistry, IRemoveAll, IGetAllTexts, ILanguageFallbacks, IBaseLanguage, IReloadTexts
{
    /// <summary>
    /// The texts and the languages, which are replaced together when the texts are loaded again.
    /// </summary>
    private sealed class Store
    {
        public volatile bool IsLoading;
        public volatile string? BaseLanguageID;
        public volatile string[] SourceLanguages = [];
        public readonly ConcurrentDictionary<LanguageIdKeyPair, string?> ApprovedTexts = new();
        public readonly ConcurrentDictionary<LanguageIdKeyPair, string?> PendingTexts = new();
        public readonly ConcurrentDictionary<string, string> LanguageFallbacks = new(StringComparer.OrdinalIgnoreCase);

        public void Clear()
        {
            ApprovedTexts.Clear();
            PendingTexts.Clear();
            LanguageFallbacks.Clear();
            SourceLanguages = [];
        }
    }

    private readonly object reloadLock = new();
    private readonly AsyncLocal<Store?> loadingStore = new();
    private volatile Store currentStore = new();

    // the one that is being loaded for the flow that loads it, otherwise the one that is complete
    private Store Current => loadingStore.Value is { IsLoading: true } loading ? loading : currentStore;

    /// <summary>
    /// Adds a local text entry to the registry.
    /// </summary>
    /// <param name="languageID">The language ID (e.g. en-US, tr-TR).</param>
    /// <param name="key">The local text key.</param>
    /// <param name="text">The translated text.</param>
    public void Add(string languageID, string key, string? text)
    {
        if (languageID == null)
            throw new ArgumentNullException(nameof(languageID));

        if (key == null)
            throw new ArgumentNullException(nameof(languageID));

        var store = Current;
        languageID = MapLanguage(store, languageID);

        if (text is null)
        {
            // probably null entry in texts.xy.json, save it to remember the key only
            var pair = new LanguageIdKeyPair(LocalText.InvariantLanguageID, key);
            store.ApprovedTexts.GetOrAdd(pair, (string?)null);
        }
        else
            store.ApprovedTexts[new LanguageIdKeyPair(languageID, key)] = text;
    }

    /// <summary>
    /// Adds a pending approval local text entry to the registry. These texts can only be seen
    /// while moderators are browsing the site. You can determine which users are moderators by
    /// implementing the <c>ILocalTextContext</c> interface and registering it through the service locator.
    /// </summary>
    /// <param name="languageID">The language ID (e.g. en-US, tr-TR).</param>
    /// <param name="key">The local text key.</param>
    /// <param name="text">The translated text.</param>
    public void AddPending(string languageID, string key, string text)
    {
        if (languageID == null)
            throw new ArgumentNullException(nameof(languageID));

        if (key == null)
            throw new ArgumentNullException(nameof(key));

        var store = Current;
        store.PendingTexts[new LanguageIdKeyPair(MapLanguage(store, languageID), key)] = text;
    }

    /// <summary>
    /// Converts the local text key to its representation in the requested language. Looks up the text
    /// in the requested language, its fallbacks, and the invariant language in order. If not found in any,
    /// <c>null</c> is returned. See <see cref="SetLanguageFallback"/> for information about language fallbacks.
    /// </summary>
    /// <param name="languageID">The language ID.</param>
    /// <param name="textKey">The local text key.</param>
    /// <param name="pending"><c>true</c> if pending approval texts should be used.</param>
    /// <returns>The localized text, or <c>null</c> if none is found.</returns>
    public string? TryGet(string languageID, string textKey, bool pending)
    {
        if (languageID == null)
            throw new ArgumentNullException(nameof(languageID));

        if (textKey == null)
            throw new ArgumentNullException(nameof(textKey));

        return TryGet(Current, languageID, textKey, pending);
    }

    private static string? TryGet(Store store, string languageID, string textKey, bool pending)
    {
        languageID = MapLanguage(store, languageID);
        var circularCheck = 0;
        LanguageIdKeyPair k;
        do
        {
            k = new LanguageIdKeyPair(languageID, textKey);

            if (pending && store.PendingTexts.TryGetValue(k, out string? s))
            {
                if (s != null)
                    return s;
            }
            else if (store.ApprovedTexts.TryGetValue(k, out s) && (s != null || languageID != LocalText.InvariantLanguageID))
                return s;
            
            // a key without a text, e.g. of a text file, or one with none at all, may have one in a source language
            if (languageID == LocalText.InvariantLanguageID)
                return TryGetFromSourceLanguages(store, textKey, pending);

            languageID = MapLanguage(store, TryGetLanguageFallback(store, languageID) ?? LocalText.InvariantLanguageID);
        }
        while (circularCheck++ < 10);

        return null;
    }

    /// <summary>
    /// Gets a text that the invariant language has none of in the languages that the code is written in besides
    /// the base language, e.g. the English text of a feature that the Turkish base language has no translation of.
    /// </summary>
    private static string? TryGetFromSourceLanguages(Store store, string textKey, bool pending)
    {
        foreach (var source in store.SourceLanguages)
        {
            var k = new LanguageIdKeyPair(source, textKey);
            if (pending && store.PendingTexts.TryGetValue(k, out var s) && s != null)
                return s;
            if (store.ApprovedTexts.TryGetValue(k, out s) && s != null)
                return s;
        }

        return null;
    }

    /// <summary>
    /// The language that the texts of a language are stored for: the invariant one for the base language.
    /// </summary>
    private static string MapLanguage(Store store, string languageID)
    {
        var baseID = store.BaseLanguageID;
        return baseID != null && string.Equals(languageID, baseID, StringComparison.OrdinalIgnoreCase) ?
            LocalText.InvariantLanguageID : languageID;
    }

    /// <inheritdoc/>
    public string? BaseLanguageID
    {
        get => Current.BaseLanguageID;
        set => Current.BaseLanguageID = string.IsNullOrEmpty(value) ? null : value;
    }

    /// <inheritdoc/>
    public IReadOnlyList<string> SourceLanguages => Current.SourceLanguages;

    /// <inheritdoc/>
    public void AddSourceLanguage(string languageID)
    {
        var store = Current;
        if (string.IsNullOrEmpty(languageID) || MapLanguage(store, languageID) == LocalText.InvariantLanguageID)
            return;

        lock (store.ApprovedTexts)
        {
            if (!store.SourceLanguages.Contains(languageID, StringComparer.OrdinalIgnoreCase))
                store.SourceLanguages = [.. store.SourceLanguages, languageID];
        }
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetLanguageFallbacks(string languageID)
    {
        if (string.IsNullOrEmpty(languageID))
            yield break;

        var store = Current;
        var circularCheck = 0;
        do
        {
            if (languageID == LocalText.InvariantLanguageID)
                yield break;

            yield return languageID = TryGetLanguageFallback(store, languageID) ?? LocalText.InvariantLanguageID;
        }
        while (circularCheck++ < 10);
    }

    /// <inheritdoc/>
    public void SetLanguageFallback(string languageID, string fallbackID)
    {
        if (languageID == null)
            throw new ArgumentNullException(nameof(languageID));

        Current.LanguageFallbacks[languageID] = fallbackID ?? throw new ArgumentNullException(nameof(fallbackID));
    }

    private static string? TryGetLanguageFallback(Store store, string languageID)
    {
        if (string.IsNullOrEmpty(languageID))
            return null;

        if (store.LanguageFallbacks.TryGetValue(languageID, out var fallbackID))
            return fallbackID;

        // not stored, as there can be any number of languages.
        // one part less, e.g. "es" for "es-419", and "zh-Hans" for "zh-Hans-CN"
        var separator = JsonLocalTextRegistration.IsValidLanguageId(languageID) ? languageID.LastIndexOf('-') : -1;
        return separator > 0 ? languageID[..separator] : LocalText.InvariantLanguageID;
    }

    /// <summary>
    /// Gets all available text keys (that have a translation in the language or any of its
    /// language fallbacks) and their local texts.
    /// </summary>
    /// <param name="languageID">The language ID (required).</param>
    /// <param name="pending"><c>true</c> if pending texts should be returned (e.g. in preview/edit mode).</param>
    /// <returns>A dictionary of all texts in the language.</returns>
    public Dictionary<string, string> GetAllAvailableTextsInLanguage(string languageID, bool pending)
    {
        if (languageID == null)
            throw new ArgumentNullException(nameof(languageID));

        var texts = new Dictionary<string, string>();

        var store = Current;
        var currentID = MapLanguage(store, languageID);
        int circularCheck = 0;

        void scanItems(IEnumerable<KeyValuePair<LanguageIdKeyPair, string?>> items)
        {
            foreach (var item in items)
            {
                if (item.Key.LanguageId != currentID)
                    continue;

                var key = item.Key.Key;

                if (texts.ContainsKey(key))
                    continue;

                if (TryGet(store, languageID, key, pending) is string text)
                    texts[key] = text;
            }
        }

        do
        {
            if (pending)
                scanItems(store.PendingTexts);

            scanItems(store.ApprovedTexts);

            if (currentID == LocalText.InvariantLanguageID)
                break;

            currentID = MapLanguage(store, TryGetLanguageFallback(store, currentID) ?? LocalText.InvariantLanguageID);
        }
        while (circularCheck++ < 10);

        // the texts that the invariant language has none of, in the languages that the code is written in
        foreach (var source in store.SourceLanguages)
        {
            currentID = source;
            if (pending)
                scanItems(store.PendingTexts);
            scanItems(store.ApprovedTexts);
        }

        return texts;
    }

    /// <inheritdoc/>
    public IDictionary<LanguageIdKeyPair, string?> GetAllTexts(bool pending)
    {
        var store = Current;
        return pending ? store.PendingTexts : store.ApprovedTexts;
    }

    /// <summary>
    /// Gets all text keys that are currently registered in any language.
    /// </summary>
    /// <param name="pending"><c>true</c> to include pending texts.</param>
    /// <returns>A set of all registered text keys.</returns>
    public HashSet<string> GetAllTextKeys(bool pending)
    {
        var result = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var k in GetAllTexts(pending).Keys)
            result.Add(k.Key);
        return result;
    }

    /// <summary>
    /// Removes all cached texts. To load them again while the application is used, prefer <see cref="ReloadTexts"/>,
    /// as there are no texts until they are loaded otherwise.
    /// </summary>
    public void RemoveAll()
    {
        Current.Clear();
    }

    /// <inheritdoc/>
    public void ReloadTexts(Action load)
    {
        if (load is null)
            throw new ArgumentNullException(nameof(load));

        lock (reloadLock)
        {
            // inside of another one, which already loads into a store of its own
            if (loadingStore.Value is { IsLoading: true } outer)
            {
                outer.Clear();
                load();
                return;
            }

            var store = new Store { IsLoading = true, BaseLanguageID = currentStore.BaseLanguageID };
            loadingStore.Value = store;
            try
            {
                load();
                currentStore = store;
            }
            finally
            {
                store.IsLoading = false;
                loadingStore.Value = null;
            }
        }
    }
}
