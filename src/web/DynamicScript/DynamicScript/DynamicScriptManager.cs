using System.IO;
using System.Text.Json;
using CompressionLevel = System.IO.Compression.CompressionLevel;

namespace Serenity.Web;

/// <summary>
/// Default implementation of <see cref="IDynamicScriptManager"/>.
/// </summary>
public partial class DynamicScriptManager : IDynamicScriptManager
{
    private readonly ConcurrentDictionary<string, IDynamicScript> registeredScripts;
    private readonly ConcurrentDictionary<string, DateTime> scriptLastChange;
    private Action<string>? scriptChanged;

    private readonly ITwoLevelCache cache;
    private readonly IPermissionService permissions;
    private readonly ITextLocalizer localizer;

    private static readonly UTF8Encoding utf8Encoding = new(true);

    /// <summary>
    /// Initializes a new instance of the <see cref="DynamicScriptManager"/> class.
    /// </summary>
    /// <param name="cache">The two level cache.</param>
    /// <param name="permissions">The permission service.</param>
    /// <param name="localizer">The text localizer.</param>
    /// <exception cref="ArgumentNullException"><paramref name="cache"/> or <paramref name="permissions"/> is <c>null</c>.</exception>
    public DynamicScriptManager(ITwoLevelCache cache, IPermissionService permissions, ITextLocalizer localizer)
    {
        this.cache = cache ?? throw new ArgumentNullException(nameof(cache));
        this.permissions = permissions ?? throw new ArgumentNullException(nameof(permissions));
        this.localizer = localizer;
        registeredScripts = new ConcurrentDictionary<string, IDynamicScript>(StringComparer.OrdinalIgnoreCase);
        scriptLastChange = new ConcurrentDictionary<string, DateTime>(StringComparer.OrdinalIgnoreCase);
        Register(new RegisteredScripts(this));
    }

    /// <inheritdoc/>
    public bool IsRegistered(string name)
    {
        return registeredScripts.ContainsKey(name);
    }

    /// <inheritdoc/>
    public void Changed(string name)
    {
        ArgumentNullException.ThrowIfNull(name);

        scriptLastChange[name] = DateTime.UtcNow;
        scriptChanged?.Invoke(name);
    }

    /// <inheritdoc/>
    public void IfNotRegistered(string name, Func<IDynamicScript> callback)
    {
        registeredScripts.GetOrAdd(name, (name) => callback());
    }

    /// <inheritdoc/>
    public void Register(INamedDynamicScript script)
    {
        ArgumentNullException.ThrowIfNull(script);
        Register(script.ScriptName, script);
    }

    /// <inheritdoc/>
    public void Register(string name, IDynamicScript script)
    {
        ArgumentNullException.ThrowIfNull(name);
        registeredScripts[name] = script ?? throw new ArgumentNullException(nameof(script));
    }

    /// <inheritdoc/>
    public Dictionary<string, string> GetRegisteredScripts()
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var s in registeredScripts)
        {
            var key = s.Key;
            // scripts the user can't access are not listed, so that e.g. their keys are not exposed
            if (key != "RegisteredScripts" &&
                s.Value.HasPermission(permissions))
            {
                result[key] = PeekScriptHash(key, s.Value);
            }
        }
        return result;
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetRegisteredScriptNames()
    {
        return registeredScripts.Keys;
    }

    /// <summary>
    /// Peeks the script hash for a script without actually executing it.
    /// </summary>
    /// <param name="name">The registration name.</param>
    /// <param name="script">The dynamic script.</param>
    /// <returns>The cached hash for the script.</returns>
    /// <exception cref="ArgumentNullException"><paramref name="name"/> is <c>null</c>.</exception>
    public string PeekScriptHash(string name, IDynamicScript script)
    {
        ArgumentNullException.ThrowIfNull(name);

        var cacheKey = GetCacheKey(name, script, json: false);

        var groupKey = script.GroupKey;

        ScriptContent? scriptContent;
        if (groupKey == null)
            scriptContent = cache.Memory.Get<ScriptContent>(cacheKey, TimeSpan.Zero, null);
        else
            scriptContent = cache.GetLocalStoreOnly<ScriptContent>(cacheKey, TimeSpan.Zero, groupKey, null);

        if (scriptContent != null &&
            scriptLastChange.TryGetValue(name, out DateTime lastChange) &&
            lastChange >= scriptContent.Time)
        {
            if (groupKey == null)
                cache.Memory.Remove(cacheKey);
            else
                cache.Remove(cacheKey);

            scriptContent = null;
        }

        var hash = scriptContent?.Hash;
        // not generated yet, use a unique value so that a stale copy is never
        // used from browser cache, e.g. after a deployment
        hash ??= DateTime.UtcNow.Ticks.ToString(CultureInfo.InvariantCulture);

        return hash;
    }

    private static string GetCacheKey(string name, IDynamicScript script, bool json)
    {
        // the names of the scripts are not case sensitive, so all spellings should have the same content
        var cacheKey = (json ? "DynamicData:" : "DynamicScript:") + name.ToUpperInvariant();
        return script is ICacheSuffix ics ? cacheKey + ":" + ics.CacheSuffix : cacheKey;
    }

    private ScriptContent EnsureScriptContent(string name, IDynamicScript script, bool json)
    {
        ArgumentNullException.ThrowIfNull(name);

        var cacheKey = GetCacheKey(name, script, json);

        ScriptContent factory() 
        {
            byte[] content;
            
            if (json) 
            {
                if (script is IGetScriptData scriptData)
                {
                    using var ms = new MemoryStream();
                    using var jsonWriter = new Utf8JsonWriter(ms);
                    JsonSerializer.Serialize(jsonWriter, scriptData.GetScriptData(),
                        JSON.Defaults.Strict);
                    jsonWriter.Flush();
                    content = ms.ToArray();
                }
                else
                {
                    throw new ValidationError(script.GetType().Name + " Doesn't implement " + nameof(IGetScriptData));
                }
            }
            else
            {
                content = utf8Encoding.GetBytes(script.GetScript());
            }

            var compressionLevel = content.Length < 4096 ? CompressionLevel.NoCompression
                : ((script.Expiration != TimeSpan.Zero &&
                    script.Expiration < TimeSpan.FromSeconds(30)) ? CompressionLevel.Fastest :
                    (name.StartsWith("Bundle", StringComparison.OrdinalIgnoreCase) ? CompressionLevel.SmallestSize :
                        content.Length < 5 * 1024 * 1024 ? CompressionLevel.Optimal : CompressionLevel.Fastest));

            return new ScriptContent(content, DateTime.UtcNow, compressionLevel);
        }
        
        var groupKey = script.GroupKey;

        ScriptContent getOrCreate()
        {
            if (groupKey == null)
                return cache.Memory.Get(cacheKey, script.Expiration, factory)!;
            else
                return cache.GetLocalStoreOnly(cacheKey, script.Expiration, groupKey, factory)!;
        };

        var scriptContent = getOrCreate();
        if (scriptLastChange.TryGetValue(name, out DateTime lastChange) &&
            lastChange >= scriptContent.Time)
        {
            if (groupKey == null)
                cache.Memory.Remove(cacheKey);
            else
                cache.Remove(cacheKey);

            return getOrCreate();
        }

        return scriptContent;
    }

    /// <inheritdoc/>
    public void Reset()
    {
        foreach (var name in registeredScripts.Keys)
            scriptLastChange[name] = DateTime.UtcNow;
    }

    /// <inheritdoc/>
    public bool HasScriptPermission(string name)
    {
        return !registeredScripts.TryGetValue(name, out var script) ||
            script.HasPermission(permissions);
    }

    /// <inheritdoc/>
    public string? GetScriptCacheSuffix(string name)
    {
        return registeredScripts.TryGetValue(name, out var script) &&
            script is ICacheSuffix cacheSuffix ? cacheSuffix.CacheSuffix : null;
    }

    /// <inheritdoc/>
    public string? GetScriptText(string name, bool json)
    {
        if (!registeredScripts.TryGetValue(name, out var script))
            return null;

        var content = EnsureScriptContent(name, script, json).Content;
        return utf8Encoding.GetString(content);
    }

    /// <inheritdoc/>
    public string GetScriptInclude(string name, string extension = ".js")
    {
        if (!registeredScripts.TryGetValue(name, out var script))
            return name;

        var hash = PeekScriptHash(name, script);

        return name + extension + "?v=" + hash;
    }

    /// <inheritdoc/>
    public IScriptContent? ReadScriptContent(string name, bool json)
    {
        if (!registeredScripts.TryGetValue(name, out var script))
            return null;

        if (!script.HasPermission(permissions))
            throw new ValidationError("AccessDenied", null,
                CoreTexts.Authorization.AccessDenied.ToString(localizer));

        return EnsureScriptContent(name, script, json);
    }

    /// <inheritdoc/>
    public event Action<string> ScriptChanged
    {
        add
        {
            lock (registeredScripts)
                scriptChanged += value;
        }
        remove
        {
            lock (registeredScripts)
                scriptChanged -= value;
        }
    }
}