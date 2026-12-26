namespace Serenity.CodeGeneration;

public partial class ServerTypingsGenerator
{
    protected virtual string MakeFriendlyName(TypeReference type, string? codeNamespace)
    {
        if (type.IsGenericInstanceType(out _))
        {
            var name = ScriptNameFor(type);
            sb.Append(name);
            sb.Append('<');

            int i = 0;
#if ISSOURCEGENERATOR
            var nt = (INamedTypeSymbol)type;
            foreach (var argument in nt.TypeArguments)
#else
            foreach (var argument in (type as GenericInstanceType)!.GenericArguments)
#endif
            {
                if (i++ > 0)
                    sb.Append(", ");

                AppendMappedType(argument, codeNamespace);
            }

            sb.Append('>');

            return name + "`" +
#if ISSOURCEGENERATOR
                nt.TypeArguments.Length;
#else
                (type as GenericInstanceType)!.GenericArguments.Count;
#endif
        }
#if ISSOURCEGENERATOR
        else if (type is INamedTypeSymbol nt2 && nt2.TypeParameters.Length > 0)
#else
        else if (type.HasGenericParameters)
#endif
        {
            var name = ScriptNameFor(type);
            sb.Append(name);
            sb.Append('<');

            int i = 0;
#if ISSOURCEGENERATOR
            foreach (var argument in nt2.TypeParameters)
#else
            foreach (var argument in type.GenericParameters)
#endif
            {
                if (i++ > 0)
                    sb.Append(", ");

                sb.Append(argument.Name);
            }

            sb.Append('>');

            return name + "`" +
#if ISSOURCEGENERATOR
                nt2.TypeParameters.Length;
#else
                type.GenericParameters.Count;
#endif
        }
        else
        {
            var name = ScriptNameFor(type);
            sb.Append(name);
            return name;
        }
    }

    public virtual string ShortenFullName(string? ns, string name, string codeNamespace,
        string containingAssembly)
    {
        var nonGeneric = name;
        var genericIdx = nonGeneric.IndexOf('`', StringComparison.Ordinal);
        if (genericIdx >= 0)
            nonGeneric = nonGeneric[..genericIdx];

        if (string.IsNullOrEmpty(containingAssembly) ||
            !assemblyNames.Contains(containingAssembly))
        {
            ExternalType? moduleType = TryFindModuleType(ns?.Length > 0 ? (ns + "." + name) : name, containingAssembly);
            if (moduleType != null)
            {
                return AddExternalImport(moduleType.Module!, nonGeneric);
            }
            return "unknown";
        }

        var filename = GetTypingFileNameFor(ns, nonGeneric);
        return AddModuleImport(filename, nonGeneric, external: false);
    }

    protected static readonly HashSet<string> UnknownAnyObject = new(StringComparer.Ordinal)
    {
        "unknown",
        "any",
        "object"
    };

    protected virtual void MakeFriendlyReference(TypeReference type, string? codeNamespace)
    {
        var ns = ScriptNamespaceFor(type);
        var assemblyName = GetAssemblyNameFor(type);
        var name = assemblyName is { Length: > 0 } && assemblyNames.Contains(assemblyName) ?
            ScriptNameFor(type) : (type.Name ?? "");
        var fullName = ShortenFullName(ns, name, codeNamespace!, assemblyName!);

        if (!UnknownAnyObject.Contains(fullName) &&
#if ISSOURCEGENERATOR
            // also in the generic type itself, whose type arguments are its own parameters
            type is INamedTypeSymbol { TypeArguments.Length: > 0 })
#else
            type.IsGenericInstanceType(out _))
#endif
        {
            var idx = fullName.IndexOf('`', StringComparison.Ordinal);
            if (idx >= 0)
                fullName = fullName[..idx];

            sb.Append(fullName);
            sb.Append('<');

            int i = 0;
#if ISSOURCEGENERATOR
            foreach (var argument in (type as INamedTypeSymbol)!.TypeArguments)
#else
            foreach (var argument in (type as GenericInstanceType)!.GenericArguments)
#endif
            {
                if (i++ > 0)
                    sb.Append(", ");

                AppendMappedType(argument, codeNamespace);
            }

            sb.Append('>');
            return;
        }

        sb.Append(fullName);
        if (UnknownAnyObject.Contains(fullName))
        {
            sb.Append($" /* {(!string.IsNullOrEmpty(ns) ? ns + "." : "")}{type.Name} */");
        }
    }

    protected virtual string? ScriptNamespaceFor(TypeReference type)
    {
        var ns = type.NamespaceOf() ?? "";
        if (ns is null or "" && type.IsNested())
            ns = type.DeclaringType().NamespaceOf();

        if (ns is not null)
        {
            if (ns.EndsWith(".Entities", StringComparison.Ordinal))
                return ns[..^".Entities".Length];

            if (ns.EndsWith(".Endpoints", StringComparison.Ordinal))
                return ns[..^".Endpoints".Length];

            if (ns.EndsWith(".Forms", StringComparison.Ordinal))
                return ns[..^".Forms".Length];

            if (ns.EndsWith(".Columns", StringComparison.Ordinal))
                return ns[..^".Columns".Length];
        }

        return ns;
    }
}