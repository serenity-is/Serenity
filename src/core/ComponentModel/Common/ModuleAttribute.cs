namespace Serenity.ComponentModel;

/// <summary>
/// Sets the module name for the row. The module name is usually the folder name
/// under the ~/Modules folder that the entity resides in.
/// </summary>
/// <seealso cref="Attribute" />
/// <remarks>
/// Initializes a new instance of the <see cref="ModuleAttribute"/> class.
/// </remarks>
/// <param name="module">The module.</param>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Struct | AttributeTargets.Interface | AttributeTargets.Enum, AllowMultiple = false, Inherited = true)]
public class ModuleAttribute(string module) : Attribute
{

    /// <summary>
    /// Gets the module.
    /// </summary>
    /// <value>
    /// The module.
    /// </value>
    public string Value { get; private set; } = module;

    /// <summary>
    /// The last parts of the namespaces that say what kind of types a namespace has, by the conventions of
    /// Serenity, e.g. ".Entities" or ".Forms", and so are never part of the name of a module.
    /// </summary>
    public static readonly IReadOnlyList<string> NamespaceSuffixes = [".Columns", ".Endpoints", ".Entities", ".Enums",
        ".Forms", ".Lookups", ".Pages", ".Repositories", ".RequestHandlers", ".Scripts"];

    /// <summary>
    /// Gets the module of a namespace: the namespace without its first part, which is usually the root namespace
    /// of the project, and without the last part when it is one of the <see cref="NamespaceSuffixes"/>, e.g.
    /// <c>Northwind</c> for <c>MyApp.Northwind.Entities</c>. What is left of a namespace with one part is the
    /// module itself, e.g. <c>MyApp</c> for <c>MyApp.Forms</c>.
    /// </summary>
    /// <param name="namespace">The namespace.</param>
    public static string AutoModuleFor(string? @namespace)
    {
        var module = @namespace ?? "";

        foreach (var suffix in NamespaceSuffixes)
        {
            if (module.EndsWith(suffix, StringComparison.Ordinal))
            {
                module = module[..^suffix.Length];
                break;
            }
        }

        // skip the first part of the namespace (usually the root namespace)
        var idx = module.IndexOf('.');
        return idx >= 0 ? module[(idx + 1)..] : module;
    }

    /// <summary>
    /// Gets the module that the automatically inferred keys of a type start with, e.g. the key of a form: the
    /// one of its <see cref="ModuleAttribute"/>, or of the row of its <see cref="BasedOnRowAttribute"/>, or else
    /// the one of its namespace, see <see cref="AutoModuleFor(string)"/>.
    /// </summary>
    /// <param name="type">The type for which to infer the module.</param>
    /// <returns>The inferred module, e.g. <c>Northwind</c> for <c>MyApp.Northwind.Forms.CustomerForm</c>.</returns>
    public static string AutoModuleFor(Type type)
    {
        if (type is null)
            throw new ArgumentNullException(nameof(type));

        var moduleAttr = type.GetCustomAttribute<ModuleAttribute>(true) ??
            type.GetCustomAttribute<BasedOnRowAttribute>(true)?.RowType?.GetCustomAttribute<ModuleAttribute>(true);

        return moduleAttr != null ? moduleAttr.Value : AutoModuleFor(type.Namespace);
    }
}