using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http;
using System.Net;
using System.Reflection;

namespace Serenity.Reporting;

/// <summary>
/// Default implementation for <see cref="IHtmlReportRenderUrlBuilder"/>
/// </summary>
public class HtmlReportCallbackUrlBuilder(
    ISiteAbsoluteUrl siteAbsoluteUrl,
    IOptionsMonitor<CookieAuthenticationOptions>? cookieOptions = null,
    IPermissionService? permissionService = null,
    IUserAccessor? userAccessor = null,
    IHttpContextAccessor? httpContextAccessor = null,
    IDataProtectionProvider? dataProtectionProvider = null) : IHtmlReportCallbackUrlBuilder
{
    /// <summary>
    /// The site absolute URL service used to resolve the internal URL of the web site.
    /// </summary>
    protected readonly ISiteAbsoluteUrl siteAbsoluteUrl = siteAbsoluteUrl ?? throw new ArgumentNullException(nameof(siteAbsoluteUrl));

    internal const string ReportAuthCookieName = ".ReportAuth";

    /// <summary>
    /// Gets the render action path for the specified report.
    /// </summary>
    /// <param name="report">The report.</param>
    protected virtual string GetRenderAction(IReport report)
    {
        return "Serenity.Extensions/Report/Render";
    }

    /// <summary>
    /// Gets the report key for the specified report, using its <see cref="ReportAttribute"/> key or its full type name.
    /// </summary>
    /// <param name="report">The report.</param>
    protected virtual string GetReportKey(IReport report)
    {
        ArgumentNullException.ThrowIfNull(report);

        var attr = report.GetType().GetCustomAttribute<ReportAttribute>(inherit: false);
        if (attr == null || string.IsNullOrEmpty(attr.ReportKey))
            return report.GetType().FullName!;

        return attr.ReportKey;
    }

    /// <summary>
    /// Gets the internal URL of the web site used to build the report callback URL.
    /// </summary>
    protected virtual string GetSiteInternalUrl()
    {
        return siteAbsoluteUrl.GetInternalUrl();
    }

    /// <summary>
    /// Gets the name of the authentication cookie to forward to the report callback.
    /// </summary>
    protected virtual string GetAuthCookieName()
    {
        return cookieOptions?.Get(CookieAuthenticationDefaults.AuthenticationScheme)?.Cookie?.Name ?? ".AspNetAuth";
    }

    /// <summary>
    /// Gets the name of the language preference cookie to forward to the report callback.
    /// </summary>
    protected virtual string GetLanguageCookieName()
    {
        return "LanguagePreference";
    }

    /// <summary>
    /// The cookie with the cultures that the report must have, which are the ones of the current request or job, e.g. "en-GB.en" for
    /// the formats and the texts. The language and format cookies are not enough for it, as they come after the choices of the user.
    /// It has no effect in an application that doesn't use the languages of the site.
    /// </summary>
    public const string CulturesCookieName = "ReportCultures";

    private const string ChunkKeySuffix = "C";
    private const string ChunkCountPrefix = "chunks-";

    private static int ParseChunksCount(string value)
    {
        if (value != null &&
            value.StartsWith(ChunkCountPrefix, StringComparison.Ordinal) &&
            int.TryParse(value.AsSpan(ChunkCountPrefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var chunksCount))
            return chunksCount;

        return 0;
    }

    /// <summary>
    /// Gets the cookies to forward to the report callback, including the report auth
    /// cookie and the current request's authentication and language cookies.
    /// </summary>
    protected virtual IEnumerable<Cookie> GetCookiesToForward()
    {
        if (dataProtectionProvider != null)
        {
            var transientGrantor = permissionService as ITransientGrantor;
            var username = userAccessor?.User?.Identity?.Name;
            var isAllGranted = transientGrantor?.IsAllGranted() ?? false;
            var granted = transientGrantor?.GetGranted() ?? [];

            if (!string.IsNullOrEmpty(username) ||
                isAllGranted ||
                granted.Any())
            {
                var token = dataProtectionProvider.CreateProtector(ReportAuthCookieName)
                    .ProtectBinary(bw =>
                    {
                        bw.Write(DateTime.UtcNow.AddMinutes(5).ToBinary());
                        bw.Write(username ?? "");
                        bw.Write(isAllGranted ? -1 : granted.Count());
                        if (!isAllGranted)
                        {
                            foreach (var p in granted)
                                bw.Write(p);
                        }
                    });
                yield return new Cookie(ReportAuthCookieName, token);
            }
        }

        if (!string.IsNullOrEmpty(CultureInfo.CurrentCulture.Name) && !string.IsNullOrEmpty(CultureInfo.CurrentUICulture.Name))
            yield return new Cookie(CulturesCookieName, CultureInfo.CurrentCulture.Name + "." + CultureInfo.CurrentUICulture.Name);

        var request = httpContextAccessor?.HttpContext?.Request;
        if (request is null)
            yield break;

        var authCookieName = GetAuthCookieName();

        if (!string.IsNullOrEmpty(authCookieName))
        {
            var authCookie = request?.Cookies[authCookieName];
            if (authCookie != null)
            {
                yield return new Cookie(authCookieName, authCookie);

                var chunksCount = ParseChunksCount(authCookie);
                if (chunksCount > 0)
                {
                    for (var chunkId = 1; chunkId <= chunksCount; chunkId++)
                    {
                        var chunkCookieName = authCookieName + ChunkKeySuffix + chunkId.ToString(CultureInfo.InvariantCulture);
                        var chunkCookie = request?.Cookies[chunkCookieName];
                        // the count is from the request, which may not have the parts
                        if (string.IsNullOrEmpty(chunkCookie))
                            break;

                        yield return new Cookie(chunkCookieName, chunkCookie);
                    }
                }
            }
        }

        var languageCookieName = GetLanguageCookieName();
        if (!string.IsNullOrEmpty(languageCookieName))
        {
            var languageCookie = request?.Cookies[languageCookieName];
            if (languageCookie != null)
                yield return new Cookie(languageCookieName, languageCookie);
        }
    }

    /// <summary>
    /// Gets the render URL for the specified report and options.
    /// </summary>
    /// <param name="report">The report.</param>
    /// <param name="renderOptions">The render options.</param>
    /// <returns>The render URL.</returns>
    public virtual HtmlReportRenderUrl GetRenderUrl(IReport report, ReportRenderOptions renderOptions)
    {
        ArgumentNullException.ThrowIfNull(report);
        ArgumentNullException.ThrowIfNull(renderOptions);

        var response = new HtmlReportRenderUrl();

        string reportKey = string.IsNullOrEmpty(renderOptions.ReportKey) ?
            GetReportKey(report) : renderOptions.ReportKey;

        response.Url = GetSiteInternalUrl();
        response.Url = UriHelper.Combine(response.Url, GetRenderAction(report) +
            "?key=" + Uri.EscapeDataString(reportKey));

        var reportParams = renderOptions.ReportParams ?? JSON.Stringify(report);

        if (!string.IsNullOrEmpty(reportParams))
            response.Url += "&opt=" + Uri.EscapeDataString(reportParams);

        response.Url += "&print=1";

        foreach (var cookie in GetCookiesToForward())
            response.CookiesToForward.Add(cookie);

        return response;
    }
}