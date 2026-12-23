using Microsoft.Extensions.Primitives;
using System.Runtime.CompilerServices;

namespace Serenity.Web;

/// <summary>
/// Keeps the assembly attributes of a type source, as they are needed several times for each page, and
/// creating them takes a noticeable time. When the type source also implements
/// <see cref="IChangeTokenProvider"/>, they are read again after its change token fires.
/// </summary>
/// <typeparam name="TAttribute">The attribute type.</typeparam>
internal sealed class AssemblyAttributeCache<TAttribute> where TAttribute : Attribute
{
    private static readonly ConditionalWeakTable<ITypeSource, AssemblyAttributeCache<TAttribute>> caches = [];

    private readonly Lock sync = new();
    private volatile TAttribute[]? attributes;

    private AssemblyAttributeCache(ITypeSource typeSource)
    {
        if (typeSource is IChangeTokenProvider changeTokenProvider)
            ChangeToken.OnChange(changeTokenProvider.GetChangeToken, Reset);
    }

    /// <summary>
    /// Gets the attributes. The array is the same one until the type source changes.
    /// </summary>
    /// <param name="typeSource">The type source.</param>
    public static TAttribute[] Get(ITypeSource typeSource)
    {
        // the item is collected with the type source
        var cache = caches.GetValue(typeSource, x => new(x));

        if (cache.attributes is { } attributes)
            return attributes;

        lock (cache.sync)
            return cache.attributes ??= [.. typeSource.GetAssemblyAttributes<TAttribute>()];
    }

    private void Reset()
    {
        lock (sync)
            attributes = null;
    }
}
