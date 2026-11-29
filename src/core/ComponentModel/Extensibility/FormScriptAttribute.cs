namespace Serenity.ComponentModel;

/// <summary>
/// Indicates that this type should generate a form script,
/// which contains information about properties in this type and
/// is an array of PropertyItem objects. Form scripts can be
/// accessed from the client side using Serenity.getForm("Key").
/// </summary>
/// <seealso cref="Attribute" />
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public sealed class FormScriptAttribute : Attribute, IPropertyItemsTextPrefixProvider
{
    /// <summary>
    /// Initializes a new instance of the <see cref="FormScriptAttribute"/> class.
    /// The key of the form script will be the full name of the type this is placed on.
    /// </summary>
    /// <exception cref="ArgumentNullException">key</exception>
    public FormScriptAttribute()
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="FormScriptAttribute"/> class.
    /// </summary>
    /// <param name="key">The key.</param>
    /// <exception cref="ArgumentNullException">key</exception>
    public FormScriptAttribute(string key)
    {
        if (string.IsNullOrEmpty(key))
            throw new ArgumentNullException("key");

        Key = key;
    }

    /// <summary>
    /// Gets the key. If no key is set, and InferKey is true, the key will be inferred automatically 
    /// from the type name, module name and namespace. If InferKey is false, the key
    /// is full type name of the type this attribute is placed on.
    /// </summary>
    /// <value>
    /// The key.
    /// </value>
    public string? Key { get; private set; }

    /// <summary>
    /// Indicates whether the key should be inferred automatically from the type name,
    /// module name and namespace. For compat, this defaults to false, resulting
    /// in using the full type name as the key.
    /// </summary>
    public bool InferKey { get; set; }

    /// <summary>
    /// If set, modifies the local text prefix that should be used
    /// instead of the automatically calculated one from Key and
    /// Namespace
    /// </summary>
    public string? LocalTextPrefix { get; set; }

    /// <summary>
    /// Permission required to access the form script. If not set, the script is public, unless the
    /// PropertyItemsScripts:PublicByDefault option is false, in which case the ReadPermission of the row type
    /// in its BasedOnRow attribute is used (DENY if the row has none), or PropertyItemsScripts:FallbackPermission
    /// (DENY by default) if there is no BasedOnRow attribute.
    /// Use "*" for forms that should be available to anonymous users, like a login form.
    /// </summary>
    public string? Permission { get; set; }

    /// <summary>
    /// Gets the prefix of the local text keys of the form: <see cref="LocalTextPrefix"/> when it is set, or
    /// <c>Forms.</c>, the key of the form and a dot.
    /// </summary>
    /// <param name="type">The type that has the attribute.</param>
    public string? GetPropertyItemsTextPrefix(Type type)
    {
        if (LocalTextPrefix is not null)
            return LocalTextPrefix;

        var key = Key;
        if (string.IsNullOrEmpty(key))
            key = InferKey ? AutoFormKeyFor(type) : type.FullName;

        return "Forms." + key + ".";
    }

    /// <summary>
    /// Gets the automatically inferred form key for the specified type.
    /// </summary>
    /// <param name="type">The type for which to infer the form key.</param>
    /// <returns>The inferred form key as a string.</returns>
    public static string AutoFormKeyFor(Type type)
    {
        var module = ModuleAttribute.AutoModuleFor(type);
        var name = type.Name;
        if (name.EndsWith("Form", StringComparison.Ordinal))
            name = name[0..^4];
        else if (name.EndsWith("Columns", StringComparison.Ordinal))
            name = name[0..^7];
        else if (name.EndsWith("Request", StringComparison.Ordinal))
            name = name[0..^7];

        return string.IsNullOrEmpty(module) ? name : module + "." + name;
    }
}