namespace Serenity.ComponentModel;

/// <summary>
/// Indicates that this method / type should generate a remote data
/// script. Data contained by remote data scripts can be accessed
/// from the client side using the Serenity.getRemoteData("Key") function.
/// </summary>
/// <seealso cref="DynamicScriptAttribute" />
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class DataScriptAttribute : Attribute
{
    /// <summary>
    /// Initializes a new instance of the <see cref="DataScriptAttribute"/> class.
    /// </summary>
    public DataScriptAttribute()
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="DataScriptAttribute"/> class.
    /// </summary>
    /// <param name="key">The key.</param>
    public DataScriptAttribute(string key)
    {
        Key = key ?? throw new ArgumentNullException(nameof(key));
    }

    /// <summary>
    /// Gets the key.
    /// </summary>
    /// <value>
    /// The key.
    /// </value>
    public string? Key { get; private set; }

    /// <summary>
    /// Permission key required to access this data script.
    /// Use special value "?" for all logged-in users.
    /// Use special value "*" for anyone including not logged-in users.
    /// </summary>
    public string? Permission { get; set; }

    /// <summary>
    /// Cache duration in seconds
    /// </summary>
    public int CacheDuration { get; set; }

    /// <summary>
    /// Gets or sets the cache group key. 
    /// Group keys are used to invalidate a group of items.
    /// </summary>
    /// <value>
    /// The cache group key.
    /// </value>
    public string? CacheGroupKey { get; set; }

    /// <summary>
    /// Gets the automatically generated key for the given type.
    /// </summary>
    /// <param name="type">The type.</param>
    /// <returns>The automatically generated key.</returns>
    public static string AutoKeyFor(Type type)
    {
        string module;
        var moduleAttr = type.GetCustomAttribute<ModuleAttribute>(true);
        if (moduleAttr != null)
            module = moduleAttr.Value;
        else
        {
            module = type.Namespace ?? "";

            if (module.EndsWith(".Lookups", StringComparison.Ordinal) || module.EndsWith(".Scripts", StringComparison.Ordinal))
                module = module[0..^8];

            var idx = module.IndexOf(".", StringComparison.Ordinal);
            if (idx >= 0)
                module = module[(idx + 1)..];
        }

        var name = type.Name;

        return string.IsNullOrEmpty(module) ? name :
            module + "." + name;
    }
}