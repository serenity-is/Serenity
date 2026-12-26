namespace Serenity.CodeGeneration;

public partial class ServerTypingsGenerator
{
    protected virtual void AppendMappedType(TypeReference? type, string? codeNamespace)
    {
        if (type == null)
        {
            sb.Append("unknown /* null type */");
            return;
        }

        var ns = type.NamespaceOf();
        bool isSystem = ns == "System";

        if (isSystem && type.Name == "String")
        {
            sb.Append("string");
            return;
        }

        if (type.Name == "dynamic")
        {
            sb.Append("any");
            return;
        }

        if (isSystem &&
            type is GenericInstanceType &&
            type.MetadataName() == "Nullable`1")
        {
            type = (type as GenericInstanceType)!.GenericArguments()[0];
            isSystem = type.NamespaceOf() == "System";
        }

        var name = type.Name;

        if (isSystem &&
            type.IsPrimitive())
        {
            if (name == "Int16" ||
                name == "Int32" ||
                name == "Int64" ||
                name == "Double" ||
                name == "Single" ||
                name == "UInt16" ||
                name == "UInt32" ||
                name == "UInt64" ||
                name == "Byte" ||
                name == "SByte")
            {
                sb.Append("number");
                return;
            }

            if (name == "Char")
            {
                sb.Append("string");
                return;
            }

            if (name == "Boolean")
            {
                sb.Append("boolean");
                return;
            }
        }

        if (isSystem &&
            name == "Decimal")
        {
            sb.Append("number");
            return;
        }

        if (isSystem &&
            name == "DateTime" ||
            name == "DateOnly" ||
            isSystem && (name is "TimeOnly" or "Uri") ||
            name == "TimeSpan" ||
            name == "DateTimeOffset" ||
            name == "Guid")
        {
            sb.Append("string");
            return;
        }

        if (type.IsArray())
        {
            if (type.ElementType() is { } et && et.NamespaceOf() == "Serenity.Services" &&
                et.Name == "SortBy")
            {
                sb.Append("string[]");
                return;
            }
        }

        if (name == "Stream" &&
            type.NamespaceOf() == "System.IO")
        {
            sb.Append("number[]");
            return;
        }

        // like the one of ListRequest in corelib
        if (name == "BaseCriteria" &&
            ns == "Serenity.Data")
        {
            sb.Append("any[]");
            return;
        }

        if (isSystem &&
            name == "Object")
        {
            sb.Append("any");
            return;
        }

        if (type.IsArray())
        {
            AppendMappedType(type.ElementType(), codeNamespace);
            sb.Append("[]");
            return;
        }

        if (type.IsGenericInstanceType(out _) &&
            type is GenericInstanceType genericInstanceType &&
            genericInstanceType.ElementType() is { } elementType &&
                elementType.NamespaceOf() == "System.Collections.Generic")
        {
            if (elementType.MetadataName() is "List`1" or "HashSet`1" or "IList`1" or "IEnumerable`1" or "ISet`1" or
                "ICollection`1" or "IReadOnlyCollection`1" or "IReadOnlyList`1" or "IReadOnlySet`1" or "SortedSet`1")
            {
                AppendMappedType(genericInstanceType.GenericArguments()[0], codeNamespace);
                sb.Append("[]");
                return;
            }

            if (elementType.MetadataName() is "Dictionary`2" or "IDictionary`2" or
                "IReadOnlyDictionary`2" or "SortedDictionary`2")
            {
                sb.Append("{ [key: ");
                var keyType = genericInstanceType.GenericArguments()[0];
                if (TypingsUtils.GetEnumTypeFrom(keyType) is { } keyEnum)
                {
                    // the keys are the names of the values in JSON, and TypeScript has no enum keys
                    EnqueueType(keyEnum.Resolve());
                    sb.Append("string");
                }
                else
                    AppendMappedType(keyType, codeNamespace);
                sb.Append("]: ");
                AppendMappedType(genericInstanceType.GenericArguments()[1], codeNamespace);
                sb.Append(" }");
                return;
            }
        }

#if ISSOURCEGENERATOR
        if (type is Microsoft.CodeAnalysis.ITypeParameterSymbol)
#else
        if (type.IsGenericParameter)
#endif
        {
            sb.Append(type.Name);
            return;
        }

        var resolvedType = type.Resolve();

        if (resolvedType != null && TypingsUtils.GetAttr(resolvedType, "Serenity.ComponentModel", "TransformIgnoreAttribute") != null)
        {
            sb.Append("any");
            return;
        }
        else
        {
            EnqueueType(type.Resolve());
            MakeFriendlyReference(type, codeNamespace);
        }
    }

    protected string ReferenceScriptType(ExternalType type)
    {
        if (type.FullName == "Serenity.Widget")
            return "Serenity.Widget<any>";

        if (type.FullName == "Serenity.CheckTreeItem")
            return "Serenity.CheckTreeItem<any>";

        var ns = type.Namespace;
        var name = type.Name;
        var sourceFile = type.SourceFile;

        if (type.Module is { Length: > 0 })
        {
            return AddModuleImport(type.Module, type.Name!, external:
                !type.Module.StartsWith('/') &&
                !type.Module.StartsWith('.'));
        }
        else if (sourceFile == null || !sourceFile.EndsWith(".d.ts", StringComparison.OrdinalIgnoreCase))
        {
            var filename = GetTypingFileNameFor(ns!, name!);
            name = AddModuleImport(filename, name!, external: false);
            ns = "";
        }

        return !string.IsNullOrEmpty(ns) ? (ns + "." + name) : name!;
    }
}