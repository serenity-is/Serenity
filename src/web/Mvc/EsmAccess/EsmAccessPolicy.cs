using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging;

namespace Serenity.Web;

/// <summary>
/// Determines who can load the files under an <c>esm</c> folder from the <c>build.esm-manifest</c>
/// in the folder and <see cref="EsmAccessControlOptions"/>. See <see cref="EsmAccessControlOptions"/> for the rules.
/// </summary>
public partial class EsmAccessPolicy
{
    private const string EsmSegment = "/esm/";

    private readonly IFileProvider fileProvider;
    private readonly EsmAccessControlOptions options;
    private readonly ILayoutScriptFileProvider? layoutScripts;
    private readonly ILogger? logger;
    private readonly List<EsmPathPattern> anonymousPatterns;
    private readonly List<(EsmPathPattern Pattern, string Permission)> permissionPatterns;
    private readonly List<EsmPathPattern> missingManifestAllowedPatterns;
    private readonly ConcurrentDictionary<string, EsmRootState> roots = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, bool> missingManifestLogged = new(StringComparer.OrdinalIgnoreCase);
    private Dictionary<string, string>? layoutModules;

    /// <summary>
    /// Creates a new instance.
    /// </summary>
    /// <param name="fileProvider">The file provider of the web root, which serves the <c>esm</c> folders</param>
    /// <param name="options">The options</param>
    /// <param name="layoutScripts">The layout script file provider, for the permissions of the layout modules</param>
    /// <param name="logger">The logger</param>
    public EsmAccessPolicy(IFileProvider fileProvider, EsmAccessControlOptions options,
        ILayoutScriptFileProvider? layoutScripts = null, ILogger? logger = null)
    {
        this.fileProvider = fileProvider ?? throw new ArgumentNullException(nameof(fileProvider));
        this.options = options ?? throw new ArgumentNullException(nameof(options));
        this.layoutScripts = layoutScripts;
        this.logger = logger;
        anonymousPatterns = EsmPathPattern.ParseList(options.AnonymousPaths);
        permissionPatterns = [.. (options.Permissions ?? [])
            .Where(x => !string.IsNullOrWhiteSpace(x.Key))
            .Select(x => (new EsmPathPattern(x.Key), string.IsNullOrWhiteSpace(x.Value) ? SpecialPermissionKeys.Deny : x.Value.Trim()))
            // the longest pattern wins, as it is the most specific
            .OrderByDescending(x => x.Item1.Pattern.Length)];
        missingManifestAllowedPatterns = EsmPathPattern.ParseList(options.MissingManifestAllowedPaths);
    }

    /// <summary>
    /// How often the manifest of an <c>esm</c> folder is checked for changes, e.g. while tsbuild is watching
    /// in development. Default is 2 seconds.
    /// </summary>
    public TimeSpan ManifestCheckInterval { get; set; } = TimeSpan.FromSeconds(2);

    /// <summary>
    /// Gets the access to the file at the request path.
    /// </summary>
    /// <param name="requestPath">The request path, excluding the path base</param>
    public EsmFileAccess GetAccess(string? requestPath)
    {
        if (string.IsNullOrEmpty(requestPath))
            return EsmFileAccess.NotHandled;

        var fullPath = NormalizePath(requestPath);
        var index = fullPath.IndexOf(EsmSegment, StringComparison.OrdinalIgnoreCase);
        if (index < 0)
            return EsmFileAccess.NotHandled;

        var root = fullPath[..(index + EsmSegment.Length)];
        var relativePath = fullPath[(index + EsmSegment.Length)..];
        if (relativePath.Length == 0)
            return EsmFileAccess.NotHandled;

        if (string.Equals(relativePath, EsmManifest.FileName, StringComparison.OrdinalIgnoreCase))
            return EsmFileAccess.Hidden;

        // a precompressed variant of a file has the same access as the file
        if (relativePath.EndsWith(".gz", StringComparison.OrdinalIgnoreCase) ||
            relativePath.EndsWith(".br", StringComparison.OrdinalIgnoreCase))
        {
            relativePath = relativePath[..^3];
            fullPath = fullPath[..^3];
        }

        var state = GetRootState(root);
        if (state.Manifest is null)
            return state.MissingManifestAccess ?? EsmFileAccess.NotHandled;

        // some file systems have a second name for a file or folder, e.g. UserPa~1.js. Only
        // the full names are in the manifest and in the pages, so others are not served
        var isListed = state.Manifest.Files.ContainsKey(relativePath);
        if (AlternateNameRegex().IsMatch(isListed ? root : fullPath))
            return EsmFileAccess.Hidden;

        // others are not kept, as a request can have any path
        if (!isListed)
            return ComputeAccess(state.Manifest, root, relativePath, fullPath);

        return state.Access.GetOrAdd(relativePath, _ => ComputeAccess(state.Manifest, root, relativePath, fullPath));
    }

    [GeneratedRegex("~[0-9]")]
    private static partial Regex AlternateNameRegex();

    /// <summary>
    /// Gets the path as the file system sees it, e.g. Windows ignores the dots and spaces at the end of a name.
    /// </summary>
    private static string NormalizePath(string path)
    {
        var parts = new List<string>();
        foreach (var part in path.Replace('\\', '/').Split('/', StringSplitOptions.RemoveEmptyEntries))
        {
            if (part == "..")
            {
                if (parts.Count > 0)
                    parts.RemoveAt(parts.Count - 1);
            }
            else if (part != ".")
                parts.Add(part);
        }

        // after the parent folders are resolved
        var names = parts.Select(x => x.TrimEnd('.', ' ')).Where(x => x.Length > 0).ToList();
        return "/" + string.Join('/', names) + (path[^1] is '/' or '\\' && names.Count > 0 ? "/" : "");
    }

    private EsmFileAccess ComputeAccess(EsmManifest manifest, string root, string relativePath, string fullPath)
    {
        IEnumerable<string> permissions;
        if (manifest.Files.TryGetValue(relativePath, out var entryIndexes))
        {
            // a file that no entry point reaches, e.g. a font or image
            if (entryIndexes is null || entryIndexes.Length == 0)
                return EsmFileAccess.Public;

            permissions = entryIndexes
                .Where(i => i >= 0 && i < manifest.Entries.Length)
                .Select(i => manifest.Entries[i])
                .Select(entry => GetEntryPermission(entry, root + entry));
        }
        else
        {
            // not in the manifest, e.g. a global bundle or a file added manually
            permissions = [GetEntryPermission(relativePath, fullPath)];
        }

        var list = permissions.Distinct(StringComparer.Ordinal).ToArray();
        if (list.Length == 0)
            return EsmFileAccess.Restricted([GetDefaultPermission()]);

        if (list.Any(LayoutFilePermissions.IsPublic))
            return EsmFileAccess.Public;

        return EsmFileAccess.Restricted(list);
    }

    /// <summary>
    /// Gets the permission of an entry point, see <see cref="EsmAccessControlOptions"/> for the rules.
    /// </summary>
    /// <param name="relativePath">The path relative to the <c>esm</c> folder</param>
    /// <param name="fullPath">The full request path</param>
    public string GetEntryPermission(string relativePath, string fullPath)
    {
        ArgumentNullException.ThrowIfNull(relativePath);
        ArgumentNullException.ThrowIfNull(fullPath);

        if (GetLayoutModules().TryGetValue(fullPath, out var layoutPermission))
            return layoutPermission;

        if (anonymousPatterns.Any(x => x.IsMatch(relativePath, fullPath)))
            return SpecialPermissionKeys.Public;

        foreach (var (pattern, permission) in permissionPatterns)
        {
            if (pattern.IsMatch(relativePath, fullPath))
                return permission;
        }

        return GetDefaultPermission();
    }

    private EsmFileAccess GetMissingManifestAccess(string root)
    {
        // a null or empty permission is invalid, and denies like elsewhere
        var permission = string.IsNullOrWhiteSpace(options.MissingManifestPermission) ?
            SpecialPermissionKeys.Deny : options.MissingManifestPermission.Trim();

        if (LayoutFilePermissions.IsPublic(permission) ||
            missingManifestAllowedPatterns.Any(x => x.IsMatch(root, root)))
            return EsmFileAccess.NotHandled;

        return EsmFileAccess.Restricted([permission]);
    }

    // a null or empty permission is invalid, and denies like elsewhere
    private string GetDefaultPermission() => string.IsNullOrWhiteSpace(options.DefaultPermission) ?
        SpecialPermissionKeys.Deny : options.DefaultPermission.Trim();

    private Dictionary<string, string> GetLayoutModules()
    {
        if (layoutModules is not null)
            return layoutModules;

        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (layoutScripts is not null)
        {
            foreach (var file in layoutScripts.GetAllFiles(module: true))
            {
                if (!file.StartsWith("~/", StringComparison.Ordinal))
                    continue;

                // a null or empty permission is invalid, and denies like elsewhere
                var permission = layoutScripts.GetPermission(file);
                result[NormalizePath(file[1..])] = string.IsNullOrWhiteSpace(permission) ?
                    SpecialPermissionKeys.Deny : permission.Trim();
            }
        }

        return layoutModules = result;
    }

    private EsmRootState GetRootState(string root)
    {
        var now = DateTime.UtcNow;
        if (roots.TryGetValue(root, out var state) &&
            now - state.CheckedAt < ManifestCheckInterval)
            return state;

        // the manifest is checked for changes at most every few seconds, e.g. while watching in development
        // without the leading slash, which all file providers accept
        var fileInfo = fileProvider.GetFileInfo(root.TrimStart('/') + EsmManifest.FileName);
        DateTimeOffset? lastModified = fileInfo.Exists ? fileInfo.LastModified : null;
        if (state is not null && state.LastModified == lastModified)
        {
            state.CheckedAt = now;
            return state;
        }

        EsmManifest? manifest = null;
        EsmFileAccess? missingManifestAccess = null;
        if (fileInfo.Exists)
        {
            try
            {
                using var stream = fileInfo.CreateReadStream();
                using var reader = new System.IO.StreamReader(stream);
                manifest = EsmManifest.Parse(reader.ReadToEnd());
            }
            catch (Exception ex)
            {
                // a manifest that can't be read denies by default rather than serving everything
                logger?.LogError(ex, "Error reading ESM manifest {Path}!", root + EsmManifest.FileName);
                manifest = new EsmManifest();
            }
        }
        else
        {
            missingManifestAccess = GetMissingManifestAccess(root);

            // a request can have any path, so only the folders that exist are kept and logged. A folder name in another
            // casing would also replace the state of the actual folder, when the file system is case sensitive
            if (!fileProvider.GetDirectoryContents(root.Trim('/')).Exists)
                return new EsmRootState(null, null, now, missingManifestAccess);

            if (missingManifestLogged.TryAdd(root, true))
            {
                var servedAs = missingManifestAccess.Kind == EsmFileAccessKind.NotHandled ?
                    "without access control" : "only with the permission \"" + missingManifestAccess.Permissions[0] + "\"";

                logger?.LogWarning("ESM access control: no {FileName} in {Root}, so its files are served {ServedAs}. " +
                    "Rebuild the project (or package) with a tsbuild version that writes the manifest, or if it is not " +
                    "built by tsbuild, list it in EsmAccessControl:MissingManifestAllowedPaths.",
                    EsmManifest.FileName, root, servedAs);
            }
        }

        state = new EsmRootState(manifest, lastModified, now, missingManifestAccess);
        roots[root] = state;
        return state;
    }
}
