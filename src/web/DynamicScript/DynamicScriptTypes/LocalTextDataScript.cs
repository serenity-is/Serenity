using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;
using Serenity.Localization;

namespace Serenity.Web;

/// <summary>
/// Local text data script to access local texts from an external app like mobile.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="LocalTextDataScript"/> class.
/// </remarks>
/// <param name="localTextRegistry">The local text registry.</param>
/// <param name="localTextPackages">The package list.</param>
/// <param name="httpContextAccessor">The HTTP context accessor.</param>
/// <param name="permissionFilter">Optional filter for texts by the permissions of the current user.</param>
/// <exception cref="ArgumentNullException">One of the arguments is <c>null</c>.</exception>
[DataScript("LocalText", CacheDuration = 3600)]
public partial class LocalTextDataScript(ILocalTextRegistry localTextRegistry, IOptions<LocalTextPackages> localTextPackages,
    IHttpContextAccessor httpContextAccessor, ILocalTextPermissionFilter? permissionFilter = null) : DataScript<IDictionary<string, string>>, ICacheSuffix
{
    private readonly ILocalTextRegistry localTextRegistry = localTextRegistry ?? throw new ArgumentNullException(nameof(localTextRegistry));
    private readonly IOptions<LocalTextPackages> localTextPackages = localTextPackages ?? throw new ArgumentNullException(nameof(localTextPackages));
    private readonly IHttpContextAccessor httpContextAccessor = httpContextAccessor ?? throw new ArgumentNullException(nameof(httpContextAccessor));
    private readonly ILocalTextPermissionFilter? permissionFilter = permissionFilter;

    // in milliseconds, short as texts in another language can be added at any time
    private const int RegisteredLanguagesLifetime = 5000;
    private volatile RegisteredLanguages? registeredLanguages;

    /// <inheritdoc/>
    public string CacheSuffix => GetLanguageId(out string packageId) + ":" + packageId +
        (permissionFilter?.GetCacheSuffix() is { Length: > 0 } permissionSuffix ? ":" + permissionSuffix : "");

    private static readonly Regex LanguageIDRegex = LanguageIDRegexGen();

    [GeneratedRegex(@"^[a-z]{2}(-[A-Z]{2})?\z")]
    private static partial Regex LanguageIDRegexGen();

    private string GetLanguageId(out string packageId)
    {
        string? languageId = httpContextAccessor?.HttpContext?.Request?.Query["lang"];
        string? pack = httpContextAccessor?.HttpContext?.Request?.Query["pack"];

        // the name as it is registered, so that all spellings have the same content
        var packages = localTextPackages.Value;
        packageId = (pack != null && packages.ContainsKey(pack) ?
            packages.Keys.FirstOrDefault(x => packages.Comparer.Equals(x, pack)) : null) ?? "Site";

        if (!string.IsNullOrEmpty(languageId) &&
            LanguageIDRegex.IsMatch(languageId))
        {
            return GetRegisteredLanguageId(languageId);
        }

        return CultureInfo.CurrentUICulture.Name.TrimToNull() ?? "invariant";
    }

    /// <summary>
    /// Gets the language that has the same texts as the requested one, which is the language itself if the
    /// registry has texts in it, or its first fallback that has. So there is no separate content for
    /// every possible code.
    /// </summary>
    private string GetRegisteredLanguageId(string languageId)
    {
        if (localTextRegistry is not IGetAllTexts allTexts)
            return languageId;

        // this is asked several times for each request
        var languages = registeredLanguages;
        if (languages is null || Environment.TickCount64 - languages.Timestamp > RegisteredLanguagesLifetime)
        {
            var timestamp = Environment.TickCount64;
            registeredLanguages = languages = new(allTexts.GetAllTexts(pending: false)
                .Select(x => x.Key.LanguageId).ToHashSet(StringComparer.Ordinal), timestamp);
        }

        var baseLanguageId = (localTextRegistry as IBaseLanguage)?.BaseLanguageID;
        var fallbacks = (localTextRegistry as ILanguageFallbacks)?.GetLanguageFallbacks(languageId) ?? [];

        foreach (var candidate in fallbacks.Prepend(languageId))
        {
            // the texts of the base language are the invariant ones
            if (candidate == LocalText.InvariantLanguageID ||
                string.Equals(candidate, baseLanguageId, StringComparison.OrdinalIgnoreCase))
                break;

            if (languages.LanguageIds.Contains(candidate))
                return candidate;
        }

        return LocalText.InvariantLanguageID;
    }

    /// <summary>
    /// Gets a local text package as a dictionary.
    /// </summary>
    /// <param name="registry">The text registry.</param>
    /// <param name="includes">The includes regex.</param>
    /// <param name="languageId">The language ID.</param>
    /// <param name="isPending"><c>true</c> to include pending texts.</param>
    /// <param name="packageId">The package ID.</param>
    /// <param name="keyFilter">Optional predicate that returns true for the keys to include,
    /// e.g. from <see cref="ILocalTextPermissionFilter.GetKeyFilter"/>.</param>
    /// <returns>A dictionary of local text keys and values.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="registry"/> is <c>null</c>.</exception>
    public static IDictionary<string, string> GetPackageData(ILocalTextRegistry registry,
        string? includes, string languageId, bool isPending, string? packageId = null,
        Func<string, bool>? keyFilter = null)
    {
        ArgumentNullException.ThrowIfNull(registry);

        var result = new Dictionary<string, string>();

        if (string.IsNullOrEmpty(includes))
            includes = "$^";

        // not compiled, as it is used once for each script that is made
        var regex = new Regex(includes, RegexOptions.IgnoreCase);
        var texts = registry is LocalTextRegistry ltr ? 
            ltr.GetAllAvailableTextsInLanguage(languageId, isPending) : [];

        foreach (var pair in texts)
            if ((regex.IsMatch(pair.Key) ||
                (packageId == "Site" && LocalTextPackages.DefaultSitePackageIncludes.IsMatch(pair.Key))) &&
                (keyFilter is null || keyFilter(pair.Key)))
                result[pair.Key] = pair.Value;

        return result;
    }

    /// <inheritdoc/>
    protected override IDictionary<string, string> GetData()
    {
        var languageId = GetLanguageId(out var packageId);

        if (localTextPackages?.Value.TryGetValue(packageId, out var includes) != true)
            includes = "^$";

        return GetPackageData(localTextRegistry, includes, languageId, false, packageId,
            permissionFilter?.GetKeyFilter());
    }
}
