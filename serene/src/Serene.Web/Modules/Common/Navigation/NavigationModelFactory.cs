using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Extensions;
using Serene.Administration;

namespace Serene.AppServices;

public class NavigationModelFactory(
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

    private string? ToAbsolute(string? url)
    {
        return url != null && url.StartsWith("~/", StringComparison.Ordinal) ?
            VirtualPathUtility.ToAbsolute(httpContextAccessor.HttpContext, url) : url;
    }

    private static string? NormalizeUrl(string? url)
    {
        if (url == null)
            return null;

        if (url.Length > 0 && url[^1] == '?')
            url = url[0..^1];

        if (url.IndexOf('?', StringComparison.Ordinal) < 0 &&
            !url.EndsWith("/", StringComparison.Ordinal))
            url += "/";

        return url;
    }

    public INavigationModel Create()
    {
        var model = new NavigationModel
        {
            Items = cache.GetLocalStoreOnly("LeftNavigationModel:NavigationItems:" +
                (userAccessor.User?.GetIdentifier() ?? "-1"),
                TimeSpan.Zero,
                [UserPermissionRow.Fields.GenerationKey, NavigationCaching.ItemsGroupKey],
                () => NavigationHelper.GetNavigationItems(permissions, typeSource, serviceProvider,
                    url => ToAbsolute(url)!))!
        };

        CalcActivePath(model);

        return model;
    }

    private void CalcActivePath(NavigationModel model)
    {
        var currentUrl = httpContextAccessor.HttpContext?.Request.GetEncodedPathAndQuery();
        model.ActiveItem = currentUrl == null ? null : FindActiveItem(model.Items, currentUrl, ToAbsolute);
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

        string? bestMatch = null;
        int bestMatchLength = 0;
        NavigationItem? bestLink = null;

        foreach (var item in items)
            SearchActivePath(item, currentUrl, toAbsolute, ref bestMatch, ref bestMatchLength, ref bestLink);

        if (bestLink != null)
            return bestLink;

        var currentPath = NormalizeUrl(currentUrl.Split('?')[0])!;
        foreach (var item in items)
            SearchParentPath(item, currentPath, toAbsolute, ref bestMatchLength, ref bestLink);

        return bestLink;
    }

    private static void SearchActivePath(NavigationItem link, string currentUrl, Func<string?, string?> toAbsolute,
        ref string? bestMatch, ref int bestMatchLength, ref NavigationItem? bestLink)
    {
        ArgumentNullException.ThrowIfNull(link);

        var url = link.Url;

        if (url != null)
        {
            url = toAbsolute(url);
            url = NormalizeUrl(url);
            if (url!.StartsWith(currentUrl, StringComparison.OrdinalIgnoreCase) &&
                string.Compare(NormalizeUrl(url.Split('?')[0]),
                NormalizeUrl(currentUrl.Split('?')[0]), StringComparison.OrdinalIgnoreCase) == 0)
            {
                    if (bestMatchLength == 0 || url.Length < bestMatchLength)
                    {
                        bestMatch = link.FullPath;
                        bestMatchLength = url.Length;
                        bestLink = link;
                    }
            }
        }

        foreach (var child in link.Children)
            SearchActivePath(child, currentUrl, toAbsolute, ref bestMatch, ref bestMatchLength, ref bestLink);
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
