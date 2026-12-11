using System.Reflection;
using Microsoft.Extensions.Options;
using Serenity.Web;

namespace Serenity.Reporting;

/// <summary>
/// Finds the columns types of exports by their keys, which are the keys of their columns scripts, with the
/// permissions of those scripts.
/// </summary>
/// <param name="typeSource">The type source.</param>
/// <param name="scriptOptions">The options of the columns scripts, which tell their permissions.</param>
public class ListExportColumnsTypes(ITypeSource typeSource, IOptions<PropertyItemsScriptOptions>? scriptOptions = null)
{
    private readonly ITypeSource typeSource = typeSource ?? throw new ArgumentNullException(nameof(typeSource));
    private readonly PropertyItemsScriptOptions scriptOptions = scriptOptions?.Value ?? new();
    private Dictionary<string, (Type Type, string? Permission)>? byKey;

    /// <summary>
    /// Finds the columns type of a key.
    /// </summary>
    /// <param name="key">The key of the columns script of the type, e.g. "Northwind.Order".</param>
    /// <param name="permission">The permission that its columns script requires, null when it is public.</param>
    /// <returns>The columns type, or null when no columns script has the key.</returns>
    public Type? Find(string key, out string? permission)
    {
        permission = null;
        if (string.IsNullOrEmpty(key))
            return null;

        byKey ??= Load();
        if (!byKey.TryGetValue(key, out var found))
            return null;

        permission = found.Permission;
        return found.Type;
    }

    private Dictionary<string, (Type Type, string? Permission)> Load()
    {
        // the same keys and permissions as ColumnsScriptRegistration gives the scripts
        var result = new Dictionary<string, (Type Type, string? Permission)>(StringComparer.Ordinal);
        foreach (var type in typeSource.GetTypesWithAttribute(typeof(ColumnsScriptAttribute)))
        {
            var attr = type.GetCustomAttribute<ColumnsScriptAttribute>();
            if (attr == null)
                continue;

            var key = attr.Key;
            if (string.IsNullOrEmpty(key))
                key = attr.InferKey ? ColumnsScriptAttribute.AutoColumnsKeyFor(type) : type.FullName!;
            result[key] = (type, scriptOptions.GetPermissionFor(type, attr.Permission));
        }
        return result;
    }
}
