using Microsoft.Extensions.Caching.Memory;
using System.Reflection;

namespace Serenity.Extensions;

/// <summary>
/// Collects the tiers that the permission keys declare with <see cref="PermissionGrantTierAttribute"/>, in the
/// <see cref="NestedPermissionKeysAttribute"/> classes and the classes nested in them.
/// </summary>
public static class PermissionGrantDefaults
{
    private const string CacheKey = "PermissionGrantDefaults";

    /// <summary>
    /// Gets the tiers the permission keys declare, from the cache, which keeps them for the lifetime of the application.
    /// </summary>
    /// <param name="memoryCache">The memory cache.</param>
    /// <param name="typeSource">The type source.</param>
    public static IReadOnlyDictionary<string, PermissionGrantTier> Get(IMemoryCache memoryCache, ITypeSource typeSource)
    {
        ArgumentNullException.ThrowIfNull(memoryCache);
        ArgumentNullException.ThrowIfNull(typeSource);

        return memoryCache.Get<IReadOnlyDictionary<string, PermissionGrantTier>>(CacheKey, TimeSpan.Zero,
            () => Collect(typeSource))!;
    }

    /// <summary>
    /// Collects the tiers the permission keys declare. A key declared more than once gets the most restrictive tier.
    /// </summary>
    /// <param name="typeSource">The type source.</param>
    public static Dictionary<string, PermissionGrantTier> Collect(ITypeSource typeSource)
    {
        ArgumentNullException.ThrowIfNull(typeSource);

        var result = new Dictionary<string, PermissionGrantTier>(StringComparer.OrdinalIgnoreCase);

        void addFrom(Type type)
        {
            foreach (var member in type.GetFields(BindingFlags.Static | BindingFlags.DeclaredOnly |
                BindingFlags.Public | BindingFlags.NonPublic))
            {
                if (member.FieldType != typeof(string) ||
                    member.GetCustomAttribute<PermissionGrantTierAttribute>() is not { } attr ||
                    member.GetValue(null) is not string key ||
                    string.IsNullOrEmpty(key))
                    continue;

                if (!result.TryGetValue(key, out var tier) || attr.Tier > tier)
                    result[key] = attr.Tier;
            }

            foreach (var nested in type.GetNestedTypes(BindingFlags.Public | BindingFlags.DeclaredOnly))
                addFrom(nested);
        }

        foreach (var type in typeSource.GetTypesWithAttribute(typeof(NestedPermissionKeysAttribute)))
            addFrom(type);

        return result;
    }
}
