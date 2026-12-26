namespace Serenity.CodeGeneration;

public partial class ServerTypingsGenerator
{
    // the names of the types in the generated code, by the full metadata names of the types
    private readonly Dictionary<string, string> scriptNames = new(StringComparer.Ordinal);

    // file systems may be case insensitive
    private readonly HashSet<string> scriptFileNames = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Gets a key for a type that is the same for all references to it, e.g. My.Outer/Paged`1 for a Paged&lt;int&gt;
    /// </summary>
    private static string GetTypeKey(TypeReference type)
    {
        var top = type;
        var key = top.MetadataName();
        while (top.IsNested())
        {
            top = top.DeclaringType();
            key = top.MetadataName() + "/" + key;
        }

        return top.NamespaceOf() + "." + key;
    }

    /// <summary>
    /// Gets the name of a type of the project in the generated code, which is also the name of its file. It is the name of the
    /// type without its type parameters. Types that would be written to the same file, e.g. two nested types with the same
    /// name, or a generic type and another one that isn't, can't have the same name, so the first one has it, and the others
    /// get a name like Outer_Item or Paged_1.
    /// </summary>
    /// <param name="type">The type, or a reference to it.</param>
    protected string ScriptNameFor(TypeReference type)
    {
        var metadataName = type.MetadataName();
        var idx = metadataName.IndexOf('`', StringComparison.Ordinal);
        var name = idx >= 0 ? metadataName[..idx] : metadataName;

        var key = GetTypeKey(type);
        if (scriptNames.TryGetValue(key, out var scriptName))
            return scriptName;

        var ns = ScriptNamespaceFor(type);
        scriptName = name;

        if (!scriptFileNames.Add(GetTypingFileNameFor(ns, scriptName)))
        {
            if (type.IsNested())
            {
                var outer = type.DeclaringType().MetadataName();
                var outerIdx = outer.IndexOf('`', StringComparison.Ordinal);
                scriptName = (outerIdx >= 0 ? outer[..outerIdx] : outer) + "_" + name;
            }
            else if (idx >= 0)
                scriptName = name + "_" + metadataName[(idx + 1)..];
            else
                scriptName = name + "_";

            var candidate = scriptName;
            for (var i = 2; !scriptFileNames.Add(GetTypingFileNameFor(ns, scriptName)); i++)
                scriptName = candidate + "_" + i.ToString(CultureInfo.InvariantCulture);
        }

        scriptNames[key] = scriptName;
        return scriptName;
    }
}
