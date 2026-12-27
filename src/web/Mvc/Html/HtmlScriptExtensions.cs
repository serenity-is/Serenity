using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Html;
using Microsoft.AspNetCore.Mvc.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using System.Net;

namespace Serenity.Web;

/// <summary>
/// Contains Serenity related helper methods that can be used in Razor CSHTML files.
/// </summary>
public static partial class HtmlScriptExtensions
{
    /// <summary>
    /// Renders a CSS stylesheet link element. If bundling is enabled, it may contain
    /// the bundle URL instead of the CSS URL. If the bundle containing the CSS file
    /// is already rendered in this context, it will return an empty string.
    /// </summary>
    /// <param name="helper">The HTML helper.</param>
    /// <param name="cssUrl">The CSS URL.</param>
    /// <returns>The rendered stylesheet link element.</returns>
    /// <exception cref="ArgumentNullException">HTML helper or <paramref name="cssUrl"/> is <c>null</c>.</exception>
    public static HtmlString Stylesheet(this IHtmlHelper helper, string cssUrl)
    {
        ArgumentNullException.ThrowIfNull(helper);
        ArgumentNullException.ThrowIfNull(cssUrl);

        if (cssUrl.EndsWith(".js", StringComparison.Ordinal))
            cssUrl = cssUrl[..^3] + ".css";

        var context = helper.ViewContext.HttpContext;
        var css = context.RequestServices.GetRequiredService<ICssBundleManager>()
            .GetCssBundle(cssUrl);

        if (!IsAlreadyIncluded(context.Items, css))
        {
            return new HtmlString(string.Format(CultureInfo.InvariantCulture,
                "    <link href=\"{0}\" rel=\"stylesheet\" type=\"text/css\"/>\n",
                WebUtility.HtmlEncode(context.RequestServices.GetRequiredService<IContentHashCache>()
                    .ResolveWithHash(context.Request.PathBase, css))));
        }
        else
            return HtmlString.Empty;
    }

    /// <summary>
    /// Automatically includes the corresponding <c>.css</c> file for an ES module if it exists next to
    /// the <c>.js</c> file.
    /// </summary>
    /// <param name="helper">The HTML helper.</param>
    /// <param name="module">The ES module.</param>
    /// <returns>The rendered stylesheet link element, or an empty string if no CSS file exists.</returns>
    public static HtmlString AutoIncludeModuleCss(this IHtmlHelper helper, string? module)
    {
        if (string.IsNullOrEmpty(module))
            return HtmlString.Empty;

        if (module.EndsWith(".js", StringComparison.Ordinal) == true &&
            module.StartsWith("~/", StringComparison.Ordinal) == true &&
            helper.ViewContext.HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>()
                .WebRootFileProvider?.GetFileInfo(module[2..^3] + ".css")?.Exists == true)
        {
            return Stylesheet(helper, module);
        }

        return HtmlString.Empty;
    }

    /// <summary>
    /// Executes the default export of a module page, usually <c>pageInit</c>.
    /// </summary>
    /// <param name="html">The HTML helper.</param>
    /// <param name="module">The module.</param>
    /// <param name="options">The options to pass to the module.</param>
    /// <param name="css"><c>true</c> to also include the module's CSS file.</param>
    /// <returns>The rendered module page init script.</returns>
    public static HtmlString ModulePageInit(this IHtmlHelper html, string module, object? options = null, bool css = true)
    {
        html.ViewData["ModulePageScript"] ??= module;
        return new HtmlString(
            (css ? AutoIncludeModuleCss(html, module) : HtmlString.Empty).Value +
            $"<script type=\"module\" nonce=\"{html.CspNonce()}\">\n" +
            $"import pageInit from '{html.ResolveWithHash(module)}';\n" +
            $"pageInit({(options != null ? JSON.StringifyIndented(options) : "")});\n" +
            $"</script>");
    }

    /// <summary>
    /// Renders individual link elements for all CSS files in a bundle if bundling is disabled,
    /// and renders a single link element containing the bundle URL if it is enabled.
    /// </summary>
    /// <param name="helper">The HTML helper.</param>
    /// <param name="bundleKey">The bundle key.</param>
    /// <returns>The rendered style bundle element.</returns>
    /// <exception cref="ArgumentNullException">Helper or <paramref name="bundleKey"/> is <c>null</c>.</exception>
    public static HtmlString StyleBundle(this IHtmlHelper helper, string bundleKey)
    {
        ArgumentNullException.ThrowIfNull(helper);

        if (string.IsNullOrEmpty(bundleKey))
            throw new ArgumentNullException(nameof(bundleKey));

        var context = helper.ViewContext.HttpContext;
        var bundleManager = context.RequestServices.GetRequiredService<ICssBundleManager>();
        var scriptManager = context.RequestServices.GetRequiredService<IDynamicScriptManager>();
        var hostEnvironment = context.RequestServices.GetRequiredService<IWebHostEnvironment>();
        var contentHashCache = context.RequestServices.GetRequiredService<IContentHashCache>();

        if (bundleManager.IsEnabled)
            return Stylesheet(helper, "dynamic://CssBundle." + bundleKey);

        StringBuilder sb = new();
        foreach (var include in bundleManager.GetBundleIncludes(bundleKey))
        {
            var cssUrl = include;
            if (string.IsNullOrEmpty(cssUrl))
                continue;

            if (cssUrl.StartsWith("dynamic://", StringComparison.OrdinalIgnoreCase))
            {
                var scriptName = cssUrl[10..];
                cssUrl = scriptManager.GetScriptInclude(scriptName, ".css");
                cssUrl = VirtualPathUtility.ToAbsolute(context, "~/DynJS.axd/" + cssUrl);
            }
            else
            {
                cssUrl = BundleUtils.ExpandVersionVariable(hostEnvironment.WebRootFileProvider, cssUrl);
                cssUrl = VirtualPathUtility.ToAbsolute(context, cssUrl);
            }

            if (!IsAlreadyIncluded(context.Items, cssUrl))
            {
                sb.AppendLine(string.Format(CultureInfo.InvariantCulture,
                    "    <link href=\"{0}\" rel=\"stylesheet\" type=\"text/css\"/>\n",
                    WebUtility.HtmlEncode(contentHashCache.ResolveWithHash(context.Request.PathBase, cssUrl))));
            }
        }

        return new HtmlString(sb.ToString());
    }

    /// <summary>
    /// Resolves a content URL by adding its hash with a <c>?v=</c> prefix.
    /// </summary>
    /// <param name="helper">The HTML helper.</param>
    /// <param name="contentUrl">The content URL.</param>
    /// <returns>The resolved URL with its hash.</returns>
    /// <exception cref="ArgumentNullException">Helper or <paramref name="contentUrl"/> is <c>null</c>.</exception>
    public static HtmlString ResolveWithHash(this IHtmlHelper helper, string contentUrl)
    {
        ArgumentNullException.ThrowIfNull(helper);

        if (string.IsNullOrEmpty(contentUrl))
            throw new ArgumentNullException(nameof(contentUrl));

        var context = helper.ViewContext.HttpContext;

        return new HtmlString(WebUtility.HtmlEncode(context.RequestServices.GetRequiredService<IContentHashCache>()
            .ResolveWithHash(context.Request.PathBase, contentUrl)));
    }

    /// <summary>
    /// Renders a script include element. If bundling is enabled, it may contain
    /// the bundle URL instead of the script URL. If the bundle containing the script file
    /// is already rendered in this context, it will return an empty string.
    /// </summary>
    /// <param name="helper">The HTML helper.</param>
    /// <param name="includeJS">The script URL.</param>
    /// <returns>The rendered script element.</returns>
    /// <exception cref="ArgumentNullException">HTML helper or <paramref name="includeJS"/> is <c>null</c>.</exception>
    public static HtmlString Script(this IHtmlHelper helper, string includeJS)
    {
        ArgumentNullException.ThrowIfNull(helper);

        if (string.IsNullOrEmpty(includeJS))
            throw new ArgumentNullException(nameof(includeJS));

        var context = helper.ViewContext.HttpContext;
        var script = context.RequestServices.GetRequiredService<IScriptBundleManager>()
            .GetScriptBundle(includeJS);
        if (!IsAlreadyIncluded(context.Items, script))
        {
            return new HtmlString(string.Format(CultureInfo.InvariantCulture,
                "    <script src=\"{0}\" type=\"text/javascript\"></script>\n",
                WebUtility.HtmlEncode(context.RequestServices.GetRequiredService<IContentHashCache>()
                    .ResolveWithHash(context.Request.PathBase, script))));
        }
        else
            return new HtmlString("");
    }

    /// <summary>
    /// Renders individual script elements for all JS files in a bundle if bundling is disabled,
    /// and renders a single script element containing the bundle URL if it is enabled.
    /// </summary>
    /// <param name="helper">The HTML helper.</param>
    /// <param name="bundleKey">The bundle key.</param>
    /// <returns>The rendered script bundle element.</returns>
    /// <exception cref="ArgumentNullException">Helper or <paramref name="bundleKey"/> is <c>null</c>.</exception>
    public static HtmlString ScriptBundle(this IHtmlHelper helper, string bundleKey)
    {
        ArgumentNullException.ThrowIfNull(helper);

        if (string.IsNullOrEmpty(bundleKey))
            throw new ArgumentNullException(nameof(bundleKey));

        var context = helper.ViewContext.HttpContext;
        var bundleManager = context.RequestServices.GetRequiredService<IScriptBundleManager>();
        var scriptManager = context.RequestServices.GetRequiredService<IDynamicScriptManager>();
        var hostEnvironment = context.RequestServices.GetRequiredService<IWebHostEnvironment>();
        var contentHashCache = context.RequestServices.GetRequiredService<IContentHashCache>();

        if (bundleManager.IsEnabled)
            return Script(helper, "dynamic://Bundle." + bundleKey);

        StringBuilder sb = new();
        foreach (var include in bundleManager.GetBundleIncludes(bundleKey))
        {
            var scriptUrl = include;
            if (string.IsNullOrEmpty(scriptUrl))
                continue;

            if (scriptUrl.StartsWith("dynamic://", StringComparison.OrdinalIgnoreCase))
            {
                var scriptName = scriptUrl[10..];
                scriptUrl = scriptManager.GetScriptInclude(scriptName);
                scriptUrl = VirtualPathUtility.ToAbsolute(context, "~/DynJS.axd/" + scriptUrl);
            }
            else
            {
                scriptUrl = BundleUtils.ExpandVersionVariable(hostEnvironment.WebRootFileProvider, scriptUrl);
                scriptUrl = VirtualPathUtility.ToAbsolute(context, scriptUrl);
            }

            if (!IsAlreadyIncluded(context.Items, scriptUrl))
            {
                sb.AppendLine(string.Format(CultureInfo.InvariantCulture,
                    "    <script src=\"{0}\" type=\"text/javascript\"></script>\n",
                    WebUtility.HtmlEncode(contentHashCache.ResolveWithHash(context.Request.PathBase, scriptUrl))));
            }
        }

        return new HtmlString(sb.ToString());
    }

    const string IncludedScriptsAndCssKey = "HtmlScriptExtensions:IncludedScriptsAndCss";

    static readonly Regex EndingWithVersionRegex = EndingWithVersionRegexGen();

    [GeneratedRegex(@"\?v=[0-9a-zA-Z_-]*$", RegexOptions.Compiled)]
    private static partial Regex EndingWithVersionRegexGen();

    internal static bool IsAlreadyIncluded(IDictionary<object, object?> contextItems, string url)
    {
        if (string.IsNullOrEmpty(url))
            return false;

        if (contextItems[IncludedScriptsAndCssKey] is not HashSet<string> included)
        {
            included = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            contextItems[IncludedScriptsAndCssKey] = included;
        }

        var urlWithoutVer = EndingWithVersionRegex.Replace(url, "");
        if (included.Contains(url) || included.Contains(urlWithoutVer))
            return true;

        included.Add(url);
        included.Add(urlWithoutVer);
        return false;
    }

    /// <summary>
    /// Gets the text content of a local text script.
    /// </summary>
    /// <param name="page">The HTML helper.</param>
    /// <param name="package">The package key.</param>
    /// <param name="isPending"><c>true</c> to include pending texts.</param>
    /// <returns>The local text script content.</returns>
    public static string GetLocalTextContent(this IHtmlHelper page, string package, bool isPending = false)
    {
        string languageId = CultureInfo.CurrentUICulture.Name.TrimToNull() ?? "invariant";
        string scriptName = Web.LocalTextScript.GetScriptName(package, languageId, isPending);
        var scriptManager = page.ViewContext.HttpContext.RequestServices.GetRequiredService<IDynamicScriptManager>();
        scriptManager.IfNotRegistered(scriptName, () =>
        {
            var services = page.ViewContext.HttpContext.RequestServices;
            var registry = services.GetRequiredService<ILocalTextRegistry>();
            var packages = services.GetRequiredService<IOptions<LocalTextPackages>>();
            var includes = packages.Value.TryGetValue(package, out var s) ? s : "";
            return new LocalTextScript(registry, package, includes, languageId, isPending,
                services.GetService<ILocalTextPermissionFilter>()) { Permission = SpecialPermissionKeys.Public };
        });

        return scriptManager.GetScriptText(scriptName) ?? "";
    }

    /// <summary>
    /// Gets the script URL for a local text script.
    /// </summary>
    /// <param name="page">The HTML helper.</param>
    /// <param name="package">The package key.</param>
    /// <param name="isPending"><c>true</c> to include pending texts.</param>
    public static string GetLocalTextInclude(this IHtmlHelper page, string package, bool isPending = false)
    {
        string languageId = CultureInfo.CurrentUICulture.Name.TrimToNull() ?? "invariant";
        string scriptName = Web.LocalTextScript.GetScriptName(package, languageId, isPending);
        var scriptManager = page.ViewContext.HttpContext.RequestServices.GetRequiredService<IDynamicScriptManager>();
        scriptManager.IfNotRegistered(scriptName, () =>
        {
            var services = page.ViewContext.HttpContext.RequestServices;
            var registry = services.GetRequiredService<ILocalTextRegistry>();
            var packages = services.GetRequiredService<IOptions<LocalTextPackages>>();
            return new LocalTextScript(registry, package, packages.Value[package], languageId, isPending,
                services.GetService<ILocalTextPermissionFilter>()) { Permission = SpecialPermissionKeys.Public };
        });

        return scriptManager.GetScriptInclude(scriptName);
    }

    /// <summary>
    /// Gets a script element for including a local text script
    /// </summary>
    /// <param name="page">HTML helper</param>
    /// <param name="package">Package key</param>
    /// <param name="isPending">True to include pending texts</param>
    public static HtmlString LocalTextScript(this IHtmlHelper page, string package, bool isPending = false)
    {
        string languageId = CultureInfo.CurrentUICulture.Name.TrimToNull() ?? "invariant";
        string scriptName = Web.LocalTextScript.GetScriptName(package, languageId, isPending);
        var scriptManager = page.ViewContext.HttpContext.RequestServices.GetRequiredService<IDynamicScriptManager>();
        scriptManager.IfNotRegistered(scriptName, () =>
        {
            var services = page.ViewContext.HttpContext.RequestServices;
            var registry = services.GetRequiredService<ILocalTextRegistry>();
            var packages = services.GetRequiredService<IOptions<LocalTextPackages>>();
            return new LocalTextScript(registry, package, packages.Value[package], languageId, isPending,
                services.GetService<ILocalTextPermissionFilter>()) { Permission = SpecialPermissionKeys.Public };
        });

        return Script(page, "dynamic://" + scriptName);
    }
}