namespace Serenity.ComponentModel;

/// <summary>
/// Sets the enumeration key of an enum, or of a <see cref="StringEnum"/>, which is used as the
/// <c>Enums.&lt;EnumKey&gt;.&lt;Name&gt;</c> prefix of its member texts.
/// </summary>
/// <seealso cref="Attribute" />
[AttributeUsage(AttributeTargets.Enum | AttributeTargets.Class, AllowMultiple = false)]
public class EnumKeyAttribute : Attribute
{
    /// <summary>
    /// Initializes a new instance of the <see cref="EnumKeyAttribute"/> class with the specified key.
    /// </summary>
    /// <param name="value"></param>
    /// <exception cref="ArgumentNullException"></exception>
    public EnumKeyAttribute(string value)
    {
        Value = value ?? throw new ArgumentNullException(nameof(value));
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="EnumKeyAttribute"/> class with the key inferred
    /// from module attribute, if available and namespace.
    /// </summary>
    public EnumKeyAttribute()
    {
        InferKey = true;
    }

    /// <summary>
    /// Gets a value indicating whether the key should be inferred.
    /// </summary>
    public bool InferKey { get; private set; }

    /// <summary>
    /// Makes the enum loaded in the browser when it is first needed, by its key, like a class implementing the
    /// <c>LazyLoadInclude</c> marker of corelib, e.g. by an enum editor on a page whose scripts don't have the enum, like the
    /// Settings page. The server typings generator then generates it even if no other generated type uses it, and the
    /// lazy type loader of the project loads it. The layout needs <c>@Html.LazyTypes()</c>. Only for an enum, not a
    /// <see cref="StringEnum"/>.
    /// </summary>
    public bool LazyLoadInclude { get; set; }

    /// <summary>
    /// The group of a lazy loaded enum, see <see cref="LazyLoadInclude"/>, whose types are loaded together in one chunk,
    /// like <c>LazyLoadInclude&lt;"Group"&gt;</c> of a class. Setting it also makes the enum lazy loaded.
    /// </summary>
    public string? LazyLoadGroup { get; set; }

    /// <summary>
    /// Gets the enum key.
    /// </summary>
    /// <value>
    /// The enum key.
    /// </value>
    public string? Value { get; private set; }

    /// <summary>
    /// Automatically generates an enum key for the specified type based on its module and name.
    /// </summary>
    /// <param name="type">The type for which to generate the enum key.</param>
    /// <returns>The generated enum key.</returns>
    public static string AutoEnumKeyFor(Type type)
    {
        string module;
        var moduleAttr = type.GetCustomAttribute<ModuleAttribute>(true);

        if (moduleAttr != null)
            module = moduleAttr.Value;
        else
        {
            module = type.Namespace ?? "";

            if (module.EndsWith(".Entities", StringComparison.Ordinal))
                module = module[0..^9];
            else if (module.EndsWith(".Enums", StringComparison.Ordinal))
                module = module[0..^6];

            // skip the first part of the namespace (usually the root namespace)
            var idx = module.IndexOf(".", StringComparison.Ordinal);
            if (idx >= 0)
                module = module[(idx + 1)..];
        }

        var name = type.Name;
        return string.IsNullOrEmpty(module) ? name : module + "." + name;
    }
}