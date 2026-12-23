using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.FileProviders;

namespace Serenity.Web;

internal static class BundleUtils
{
    internal static ConcurrentDictionary<string, string> expandVersion;

    static BundleUtils()
    {
        expandVersion = new ConcurrentDictionary<string, string>();
    }

    public static void ClearVersionCache()
    {
        expandVersion.Clear();
    }

    public static string? GetLatestVersion(IFileProvider fileProvider, string path, string pattern)
    {
        ArgumentNullException.ThrowIfNull(path);

        ArgumentNullException.ThrowIfNull(pattern);

        var regex = new Regex(pattern);

        var files = fileProvider.GetDirectoryContents(path);
        Version? maxVersion = null;
        string? maxName = null;
        foreach (var file in files)
        {
            var match = regex.Match(file.Name);
            if (match.Success &&
                match.Groups.Count > 1 &&
                match.Groups[1].Value != null &&
                Version.TryParse(match.Groups[1].Value, out Version? v) &&
                (maxVersion == null || v >= maxVersion))
            {
                maxVersion = v;
                maxName = file.Name;
            }
        }

        return maxName;
    }

    public static string ExpandVersionVariable(IFileProvider fileProvider, string scriptUrl)
    {
        if (string.IsNullOrEmpty(scriptUrl))
            return scriptUrl;

        var tpl = "{version}";
        var idx = scriptUrl.IndexOf(tpl, StringComparison.OrdinalIgnoreCase);

        if (idx < 0)
            return scriptUrl;

        if (expandVersion.TryGetValue(scriptUrl, out string? result))
            return result;

        var before = scriptUrl[..idx];
        var extension = System.IO.Path.GetExtension(scriptUrl);

        var path = before.StartsWith("~/", StringComparison.Ordinal) ? before[2..] : before;
        path = System.IO.Path.GetDirectoryName(path) ?? "";

        var beforeName = System.IO.Path.GetFileName(before);

        string? getLatest(string after) => GetLatestVersion(fileProvider, path, "^" + Regex.Escape(beforeName) +
            @"([0-9]+(\.[0-9]+)*)" + Regex.Escape(after) + "$");

        // everything after the version, e.g. .min.js, and any file with the extension if there is no such one
        var latest = getLatest(scriptUrl[(idx + tpl.Length)..]) ?? getLatest(extension ?? "");
        if (latest == null)
        {
            expandVersion[scriptUrl] = scriptUrl;
            return scriptUrl;
        }

        result = PathHelper.ToUrl(System.IO.Path.Combine(System.IO.Path.GetDirectoryName(before) ?? "", latest));
        expandVersion[scriptUrl] = result;
        return result;
    }

    /// <summary>
    /// Converts an address to the form that starts with <c>~/</c>, which is the same with and without a request,
    /// e.g. at the start of the application, when the site is under a virtual folder.
    /// </summary>
    /// <param name="contextAccessor">The HTTP context accessor.</param>
    /// <param name="url">The address.</param>
    /// <returns>The app relative address, or null if it is not one of the application.</returns>
    public static string? ToAppRelative(IHttpContextAccessor? contextAccessor, string url)
    {
        if (string.IsNullOrEmpty(url))
            return null;

        if (url.StartsWith("~/", StringComparison.Ordinal))
            return url;

        // an address of another host without the protocol
        if (url.StartsWith("//", StringComparison.Ordinal))
            return null;

        var rootUrl = VirtualPathUtility.ToAbsolute(contextAccessor, "~/");
        return url.StartsWith(rootUrl, StringComparison.OrdinalIgnoreCase) ? "~/" + url[rootUrl.Length..] : null;
    }

    public static string? DoReplacements(string scriptUrl, Dictionary<string, object> replacements)
    {
        int idx = 0;
        do
        {
            idx = scriptUrl.IndexOf('{', idx);
            if (idx < 0)
                break;

            var end = scriptUrl.IndexOf('}', idx + 1);
            if (end < 0)
                break;

            var key = scriptUrl.Substring(idx + 1, end - idx - 1);
            if (string.IsNullOrEmpty(key))
                return null;

            if (key == "version")
            {
                idx = end + 1;
                continue;
            }

            bool falsey = key.StartsWith('!');
            if (falsey)
                key = key[1..];

            if (string.IsNullOrEmpty(key))
                return null;

            if (replacements == null ||
                !replacements.TryGetValue(key, out object? value))
            {
                value = null;
            }

            string replace;
            if (falsey)
            {
                if (value is bool b && b == true)
                    return null;

                if (value != null && (value is not bool b2 || (b2 == true)))
                    return null;

                replace = "";
            }
            else
            {
                if (value == null)
                    return null;

                if (value is bool b && b == false)
                    return null;

                if (value is bool b2 && b2 == true)
                    replace = "";
                else
                    replace = value.ToString() ?? "";
            }

            scriptUrl = scriptUrl[..idx] + replace + scriptUrl[(end + 1)..];
            idx += replace.Length;
        }
        while (idx < scriptUrl.Length - 1);

        return scriptUrl;
    }

    public static Dictionary<string, List<string>> ExpandBundleIncludes(Dictionary<string, string[]> bundles,
        string bundlePrefix, string bundleType)
    {
        var recursionCheck = new HashSet<string>();

        var bundleIncludes = new Dictionary<string, List<string>>();
        List<string> listBundleIncludes(string bundleKey)
        {
            var includes = new List<string>();

            if (!bundles.TryGetValue(bundleKey, out string[]? sourceFiles) ||
                sourceFiles == null ||
                sourceFiles.Length == 0)
                return includes;

            foreach (var sourceFile in sourceFiles)
            {
                if (string.IsNullOrEmpty(sourceFile))
                    continue;

                if (sourceFile.StartsWith(bundlePrefix, StringComparison.OrdinalIgnoreCase))
                {
                    var subBundleKey = sourceFile[bundlePrefix.Length..];
                    if (recursionCheck != null)
                    {
                        if (recursionCheck.Contains(subBundleKey) || recursionCheck.Count > 100)
                            throw new InvalidOperationException(string.Format(CultureInfo.CurrentCulture,
                                "Caught infinite recursion with {1} bundles '{0}'!",
                                    string.Join(", ", recursionCheck), bundleType));
                    }
                    else
                        recursionCheck = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                    recursionCheck.Add(subBundleKey);
                    try
                    {
                        includes.AddRange(listBundleIncludes(subBundleKey));
                    }
                    finally
                    {
                        recursionCheck.Remove(subBundleKey);
                    }
                }
                else
                    includes.Add(sourceFile);
            }

            return includes;
        }

        foreach (var bundleKey in bundles.Keys)
        {
            var includes = listBundleIncludes(bundleKey);
            bundleIncludes[bundleKey] = includes;
        }

        return bundleIncludes;
    }
}