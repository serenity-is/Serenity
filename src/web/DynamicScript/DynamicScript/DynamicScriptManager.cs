using Microsoft.Extensions.Caching.Memory;
using System.IO;
using System.Runtime.CompilerServices;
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

    private readonly Dictionary<string, ScriptGeneration> generations = [];
    private readonly AsyncLocal<ScriptGeneration?> currentGeneration = new();
    private long lastGenerationNumber;

    private static readonly UTF8Encoding utf8Encoding = new(true);

    /// <summary>
    /// The contents that depend on e.g. the permissions of the user are dropped when nobody
    /// asks for them or their hash in this time, as there may be one for each user.
    /// </summary>
    private static readonly TimeSpan variantSlidingExpiration = TimeSpan.FromHours(1);

    // the time after which what has failed is tried again
    private static readonly TimeSpan temporaryExpiration = EsBuild.EsBuildCLISource.RetryAfter;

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
        // many scripts have the same permission, and each page asks for this list
        var permissions = new RememberingPermissionService(this.permissions);
        var notGenerated = DateTime.UtcNow.Ticks.ToString(CultureInfo.InvariantCulture);
        foreach (var s in registeredScripts)
        {
            var key = s.Key;
            // scripts the user can't access are not listed, so that e.g. their keys are not exposed
            if (key != "RegisteredScripts" &&
                s.Value.HasPermission(permissions))
            {
                // the client loads the ones with data as JSON, so the hash of that form is used. If nobody
                // has asked for it yet, the hash of the script form also identifies the current data
                var suffix = GetCacheSuffix(s.Value, permissions);
                result[key] = (s.Value is IGetScriptData ?
                    PeekScriptContent(key, s.Value, GetCacheKeyWithSuffix(key, suffix, json: true))?.Hash : null) ??
                    PeekScriptContent(key, s.Value, GetCacheKeyWithSuffix(key, suffix, json: false))?.Hash ??
                    notGenerated;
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

        // when it is not generated yet, use a unique value so that a stale copy is never
        // used from browser cache, e.g. after a deployment
        return PeekScriptContent(name, script, json: false)?.Hash ??
            DateTime.UtcNow.Ticks.ToString(CultureInfo.InvariantCulture);
    }

    private ScriptContent? PeekScriptContent(string name, IDynamicScript script, bool json)
    {
        return PeekScriptContent(name, script, GetCacheKey(name, script, json));
    }

    private ScriptContent? PeekScriptContent(string name, IDynamicScript script, string cacheKey)
    {
        var groupKey = script.GroupKey;

        ScriptContent? scriptContent;
        if (groupKey == null)
            scriptContent = cache.Memory.Get<ScriptContent>(cacheKey, TimeSpan.Zero, null);
        else
            scriptContent = cache.GetLocalStoreOnly<ScriptContent>(cacheKey, TimeSpan.Zero, groupKey, null);

        if (scriptContent != null &&
            IsChangedSince(name, scriptContent.Time))
        {
            if (groupKey == null)
                cache.Memory.Remove(cacheKey);
            else
                cache.Remove(cacheKey);

            return null;
        }

        return scriptContent;
    }

    private bool IsChangedSince(string name, DateTime time)
    {
        return scriptLastChange.TryGetValue(name, out DateTime lastChange) && lastChange >= time;
    }

    private static string GetCacheKey(string name, IDynamicScript script, bool json)
    {
        return GetCacheKeyWithSuffix(name, (script as ICacheSuffix)?.CacheSuffix, json);
    }

    private static string? GetCacheSuffix(IDynamicScript script, IPermissionService permissions)
    {
        return script is IPermissionCacheSuffix pcs ? pcs.GetCacheSuffix(permissions) : (script as ICacheSuffix)?.CacheSuffix;
    }

    // the suffix is null only for the scripts that don't have one
    private static string GetCacheKeyWithSuffix(string name, string? suffix, bool json)
    {
        var cacheKey = GetCacheKeyWithoutSuffix(name, json);
        return suffix is null ? cacheKey : cacheKey + ":" + suffix;
    }

    private static string GetCacheKeyWithoutSuffix(string name, bool json)
    {
        // the names of the scripts are not case sensitive, so all spellings should have the same content
        return (json ? "DynamicData:" : "DynamicScript:") + name.ToUpperInvariant();
    }

    private ScriptContent EnsureScriptContent(string name, IDynamicScript script, bool json)
    {
        ArgumentNullException.ThrowIfNull(name);

        var cacheKey = GetCacheKey(name, script, json);

        var scriptContent = PeekScriptContent(name, script, cacheKey);
        if (scriptContent != null)
            return scriptContent;

        // it is not kept, and may be different for each request
        if (script.Expiration < TimeSpan.Zero)
            return GenerateScriptContent(name, script, json);

        // a script that always asks for itself gets an exception instead of ending the process
        RuntimeHelpers.EnsureSufficientExecutionStack();

        var current = currentGeneration.Value;
        var requestNumber = Interlocked.Read(ref lastGenerationNumber);
        var startedAgain = false;

        while (true)
        {
            ScriptGeneration? generation;
            Task<ScriptContent>? running = null;
            lock (generations)
            {
                // one that has failed is still here for a moment, and waiting for it again would not be a new attempt
                if (generations.TryGetValue(cacheKey, out generation) &&
                    !generation.Completion!.Task.IsFaulted &&
                    !IsChangedSince(name, generation.Time))
                {
                    // the script asks for itself, directly or by another one, so waiting would never end
                    if (current != null && generation.DependsOn(current))
                        break;

                    running = generation.Completion!.Task;
                }
                else
                {
                    generation = new(Interlocked.Increment(ref lastGenerationNumber), DateTime.UtcNow);
                    generations[cacheKey] = generation;
                }

                current?.AddDependency(generation);
            }

            if (running == null)
                return RunGeneration(generation, current, cacheKey, name, script, json);

            try
            {
                scriptContent = running.GetAwaiter().GetResult();
            }
            catch (OperationCanceledException) when (!startedAgain)
            {
                // the request that has started it was canceled, which is not a reason for this one to fail. Only once, as
                // a script whose own source doesn't answer in time ends with the same exception
                startedAgain = true;
                continue;
            }
            finally
            {
                lock (generations)
                    current?.RemoveDependency(generation);
            }

            // when it was started before this request, a change in between may be missing
            if (generation.Number > requestNumber)
                return scriptContent;

            scriptContent = PeekScriptContent(name, script, cacheKey);
            if (scriptContent != null)
                return scriptContent;
        }

        return GenerateScriptContent(name, script, json);
    }

    private ScriptContent RunGeneration(ScriptGeneration generation, ScriptGeneration? parent, string cacheKey,
        string name, IDynamicScript script, bool json)
    {
        var completion = generation.Completion!;
        currentGeneration.Value = generation;
        try
        {
            // another request may have just ended
            var scriptContent = PeekScriptContent(name, script, cacheKey);
            if (scriptContent == null)
            {
                scriptContent = GenerateAndCacheScriptContent(cacheKey, name, script, json);

                // it has changed meanwhile, or it is the one of a generation that was started before a change
                if (IsChangedSince(name, scriptContent.Time))
                    scriptContent = PeekScriptContent(name, script, cacheKey) ??
                        GenerateAndCacheScriptContent(cacheKey, name, script, json);
            }

            completion.SetResult(scriptContent);
            return scriptContent;
        }
        catch (Exception ex)
        {
            completion.SetException(ex);
            // avoids an unobserved task exception when no other request waits for it
            _ = completion.Task.Exception;
            throw;
        }
        finally
        {
            currentGeneration.Value = parent;
            lock (generations)
            {
                parent?.RemoveDependency(generation);
                if (generations.TryGetValue(cacheKey, out var registered) &&
                    ReferenceEquals(registered, generation))
                    generations.Remove(cacheKey);
                generation.End();
            }
        }
    }

    private ScriptContent GenerateAndCacheScriptContent(string cacheKey, string name, IDynamicScript script, bool json)
    {
        ScriptContent factory() => GenerateScriptContent(name, script, json);

        var groupKey = script.GroupKey;
        var scriptContent = groupKey == null ?
            cache.Memory.Get(cacheKey, script.Expiration, factory)! :
            cache.GetLocalStoreOnly(cacheKey, script.Expiration, groupKey, factory)!;

        var isVariant = cacheKey.Length > GetCacheKeyWithoutSuffix(name, json).Length + 1;
        if (isVariant || scriptContent.IsTemporary)
        {
            var options = new MemoryCacheEntryOptions();
            if (isVariant)
                options.SlidingExpiration = variantSlidingExpiration;

            if (script.Expiration > TimeSpan.Zero)
                options.AbsoluteExpirationRelativeToNow = script.Expiration;

            if (scriptContent.IsTemporary && !(script.Expiration > TimeSpan.Zero && script.Expiration < temporaryExpiration))
                options.AbsoluteExpirationRelativeToNow = temporaryExpiration;

            cache.Memory.Set(cacheKey, scriptContent, options);

            // the one that is kept with the content of a group would stay in the memory otherwise
            var generationKey = cacheKey + TwoLevelCache.GenerationSuffix;
            if (groupKey != null && cache.Memory.TryGetValue(generationKey, out var generation))
                cache.Memory.Set(generationKey, generation, options);
        }

        return scriptContent;
    }

    private ScriptContent GenerateScriptContent(string name, IDynamicScript script, bool json)
    {
        // taken before the script is generated, so that a change during that counts as a later one
        var time = DateTime.UtcNow;

        // it can be registered again after this one was read, e.g. when a file of a bundle changes. One that has another
        // key, e.g. as it depends on the user, must not be kept as the content of this one
        if (registeredScripts.TryGetValue(name, out var registered) &&
            !ReferenceEquals(registered, script) &&
            GetCacheKey(name, registered, json) == GetCacheKey(name, script, json))
            script = registered;

        byte[] content;
        using var scope = new TemporaryContentScope();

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

        return new ScriptContent(content, time, compressionLevel)
        {
            IsTemporary = scope.IsTemporary
        };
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

        var scriptContent = EnsureScriptContent(name, script, json);

        // a script that includes this one, e.g. a bundle, is also temporary
        if (scriptContent.IsTemporary)
            TemporaryContentScope.Mark();

        return utf8Encoding.GetString(scriptContent.Content);
    }

    /// <inheritdoc/>
    public string GetScriptInclude(string name, string extension = ".js")
    {
        if (!registeredScripts.TryGetValue(name, out var script))
            return name;

        // the page asks for it right after, so it is generated here if it isn't yet, e.g. after a restart. With a
        // temporary value in the address, the browser would download again what it has, both now and in the next page
        var hash = PeekScriptContent(name, script, json: false)?.Hash ??
            TryGenerateScriptHash(name, script) ??
            PeekScriptHash(name, script);

        return name + extension + "?v=" + hash;
    }

    private string? TryGenerateScriptHash(string name, IDynamicScript script)
    {
        // the ones that are not kept would be generated twice, and are different each time
        if (script.Expiration < TimeSpan.Zero || !script.HasPermission(permissions))
            return null;

        try
        {
            return EnsureScriptContent(name, script, json: false).Hash;
        }
        catch (Exception)
        {
            // the request for the script itself reports it, and the page may work without it
            return null;
        }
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