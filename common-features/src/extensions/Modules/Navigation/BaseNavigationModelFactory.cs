using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Extensions;
using Serenity.Navigation;

namespace Serenity.Extensions;

/// <summary>
/// Base navigation model factory that lists the navigation items that the user has permission for, and finds the one of
/// the current page.
/// </summary>
/// <param name="cache">Cache</param>
/// <param name="httpContextAccessor">HTTP context accessor</param>
/// <param name="permissions">Permission service</param>
/// <param name="serviceProvider">Service provider, for the navigation item sources</param>
/// <param name="typeSource">Type source, with the navigation attributes</param>
/// <param name="userAccessor">User accessor</param>
public abstract class BaseNavigationModelFactory(
    ITwoLevelCache cache,
    IHttpContextAccessor httpContextAccessor,
    IPermissionService permissions,
    IServiceProvider serviceProvider,
    ITypeSource typeSource,
    IUserAccessor userAccessor) : INavigationModelFactory
{
    private readonly ITwoLevelCache cache = cache ?? throw new ArgumentNullException(nameof(cache));
    private readonly IHttpContextAccessor httpContextAccessor = httpContextAccessor ?? throw new ArgumentNullException(nameof(httpContextAccessor));
    private readonly IPermissionService permissions = permissions ?? throw new ArgumentNullException(nameof(permissions));
    private readonly IServiceProvider serviceProvider = serviceProvider ?? throw new ArgumentNullException(nameof(serviceProvider));
    private readonly ITypeSource typeSource = typeSource ?? throw new ArgumentNullException(nameof(typeSource));
    private readonly IUserAccessor userAccessor = userAccessor ?? throw new ArgumentNullException(nameof(userAccessor));

    /// <summary>
    /// Gets the cache group key that expires when the permissions of a user change, e.g. the generation key of the user
    /// permission row. The items also expire with <see cref="NavigationCaching.ItemsGroupKey"/>.
    /// </summary>
    protected abstract string GetCacheGroupKey();

    /// <summary>
    /// Gets the cache key of the items for the current user.
    /// </summary>
    protected virtual string GetCacheKey() => "LeftNavigationModel:NavigationItems:" + (userAccessor.User?.GetIdentifier() ?? "-1");

    /// <summary>
    /// Gets the cache duration of the items. Default is zero, meaning they are cached until one of the group keys expires.
    /// </summary>
    protected virtual TimeSpan GetCacheDuration() => TimeSpan.Zero;

    /// <summary>
    /// Gets the items for the current user, when they are not in the cache.
    /// </summary>
    protected virtual List<NavigationItem> GetNavigationItems()
    {
        return NavigationHelper.GetNavigationItems(permissions, typeSource, serviceProvider, url => ToAbsolute(url)!);
    }

    /// <summary>
    /// Converts an address like "~/Northwind/Order" to an absolute path. Any other address is returned as it is.
    /// </summary>
    /// <param name="url">The address</param>
    protected virtual string? ToAbsolute(string? url)
    {
        return url != null && url.StartsWith("~/", StringComparison.Ordinal) ?
            VirtualPathUtility.ToAbsolute(httpContextAccessor.HttpContext, url) : url;
    }

    /// <inheritdoc/>
    public virtual INavigationModel Create()
    {
        var items = cache.GetLocalStoreOnly(GetCacheKey(), GetCacheDuration(),
            [GetCacheGroupKey(), NavigationCaching.ItemsGroupKey], GetNavigationItems)!;

        var currentUrl = httpContextAccessor.HttpContext?.Request.GetEncodedPathAndQuery();
        return new DefaultNavigationModel
        {
            Items = items,
            ActiveItem = currentUrl == null ? null : FindActiveItem(items, currentUrl, ToAbsolute)
        };
    }

    /// <summary>
    /// Finds the link of the page with an address, or else the one of the page that the address is a part of, e.g. the link
    /// "/Northwind/Order" for one of its records, "/Northwind/Order/11077".
    /// </summary>
    /// <param name="items">The navigation items</param>
    /// <param name="currentUrl">The path and the query of the page</param>
    /// <param name="toAbsolute">Converts an address like "~/Northwind/Order" to an absolute path</param>
    public static NavigationItem? FindActiveItem(IEnumerable<NavigationItem> items, string currentUrl, Func<string?, string?> toAbsolute)
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentNullException.ThrowIfNull(currentUrl);
        ArgumentNullException.ThrowIfNull(toAbsolute);

        int bestMatchLength = 0;
        NavigationItem? bestLink = null;

        foreach (var item in items)
            SearchActivePath(item, currentUrl, toAbsolute, ref bestMatchLength, ref bestLink);

        if (bestLink != null)
            return bestLink;

        var currentPath = NormalizeUrl(currentUrl.Split('?')[0])!;
        foreach (var item in items)
            SearchParentPath(item, currentPath, toAbsolute, ref bestMatchLength, ref bestLink);

        return bestLink;
    }

    private static string? NormalizeUrl(string? url)
    {
        if (url == null)
            return null;

        if (url.EndsWith('?'))
            url = url[0..^1];

        if (!url.Contains('?', StringComparison.Ordinal) && !url.EndsWith('/'))
            url += "/";

        return url;
    }

    private static void SearchActivePath(NavigationItem link, string currentUrl, Func<string?, string?> toAbsolute,
        ref int bestMatchLength, ref NavigationItem? bestLink)
    {
        var url = NormalizeUrl(toAbsolute(link.Url));
        if (url != null &&
            url.StartsWith(currentUrl, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(NormalizeUrl(url.Split('?')[0]), NormalizeUrl(currentUrl.Split('?')[0]), StringComparison.OrdinalIgnoreCase) &&
            (bestMatchLength == 0 || url.Length < bestMatchLength))
        {
            bestMatchLength = url.Length;
            bestLink = link;
        }

        foreach (var child in link.Children)
            SearchActivePath(child, currentUrl, toAbsolute, ref bestMatchLength, ref bestLink);
    }

    private static void SearchParentPath(NavigationItem link, string currentPath, Func<string?, string?> toAbsolute,
        ref int bestMatchLength, ref NavigationItem? bestLink)
    {
        // the longest link without a query whose path the page is under, but not the home page, which all pages are under
        var url = NormalizeUrl(toAbsolute(link.Url));
        if (url != null && url.Contains('/', StringComparison.Ordinal) && !url.Contains('?', StringComparison.Ordinal) &&
            url != NormalizeUrl(toAbsolute("~/")) && url.Length > bestMatchLength &&
            currentPath.StartsWith(url, StringComparison.OrdinalIgnoreCase))
        {
            bestMatchLength = url.Length;
            bestLink = link;
        }

        foreach (var child in link.Children)
            SearchParentPath(child, currentPath, toAbsolute, ref bestMatchLength, ref bestLink);
    }
}
