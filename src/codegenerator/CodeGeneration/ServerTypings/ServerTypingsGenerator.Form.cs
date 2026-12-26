#if !ISSOURCEGENERATOR
using Mono.Cecil.Cil;
#endif
using Microsoft.CodeAnalysis;

namespace Serenity.CodeGeneration;

public partial class ServerTypingsGenerator
{
    const string requestSuffix = "Request";

    private static string AutoDetermineEditorType(TypeReference valueType, TypeReference? basedOnFieldType)
    {
        if (TypingsUtils.GetEnumTypeFrom(valueType) != null)
            return "Enum";

        if (basedOnFieldType != null &&
            TypingsUtils.GetEnumTypeFrom(basedOnFieldType) != null)
            return "Enum";

        valueType = (TypingsUtils.GetNullableUnderlyingType(valueType) ?? valueType).Resolve();

        if (valueType.NamespaceOf() == "System")
        {
            if (valueType.Name == "String")
                return "String";

            if (valueType.Name == "Int32" ||
                valueType.Name == "Int16")
                return "Integer";

            if (valueType.Name == "DateTime")
                return "Date";

            if (valueType.Name == "Boolean")
                return "Boolean";

            if (valueType.Name == "Decimal" ||
                valueType.Name == "Double" ||
                valueType.Name == "Single")
                return "Decimal";
        }

        return "String";
    }

#if ISSOURCEGENERATOR
    private string? GetAttributeKeyViaBaseCtorCall(TypeReference attributeType)
    {
        return TypingsUtils.GetAttributeKeyViaBaseCtorCall(attributeType, Compilation, cancellationToken);
    }
#else
#pragma warning disable CA1822 // Mark members as static
    private string? GetAttributeKeyViaBaseCtorCall(TypeReference attributeType)
    {
        return TypingsUtils.GetAttributeKeyViaBaseCtorCall(attributeType);
    }
#pragma warning restore CA1822 // Mark members as static
#endif

    private string? GetEditorTypeFromAttribute(CustomAttribute editorTypeAttr)
    {
        if (editorTypeAttr.AttributeType() is not { } attributeType)
            return null;

        string attrFullName = attributeType.FullNameOf();

        if (attrFullName is "Serenity.ComponentModel.EditorTypeAttribute"
                or "Serenity.ComponentModel.CustomEditorAttribute" &&
                TypingsUtils.GetAttributeKeyViaConstructorArgument(editorTypeAttr) is string ctorArgKey)
            return ctorArgKey;

        if ((TypingsUtils.GetAttributeKeyViaKeyConstant(attributeType) ??
             GetAttributeKeyViaBaseCtorCall(attributeType)) is string typeKey)
            return typeKey;

        if (attrFullName is not null &&
            attrFullName.EndsWith("Attribute", StringComparison.Ordinal))
            return attrFullName[..^"Attribute".Length];

        return attrFullName;
    }

    private string? GetEditorTypeKeyFrom(TypeReference propertyType, TypeReference? basedOnFieldType, CustomAttribute? editorTypeAttr)
    {
        if (editorTypeAttr == null)
            return AutoDetermineEditorType(propertyType, basedOnFieldType);

        return GetEditorTypeFromAttribute(editorTypeAttr);
    }

    public static int IndexOf<T>(IEnumerable<T> source, Func<T, bool> predicate)
    {
        int index = 0;
        foreach (T item in source)
        {
            if (predicate(item))
                return index;
            index++;
        }
        return -1;
    }

    private IEnumerable<string> GetDialogTypeKeyRefs(CustomAttribute? editorTypeAttr)
    {
        if (editorTypeAttr != null)
        {
            var dialogType = editorTypeAttr.NamedArguments().FirstOrDefault(x => string.Equals(x.Name(), "DialogType")).ArgumentValue() as string;
            if (dialogType is { Length: > 0 })
                yield return dialogType;
            else
            {
                var inplaceAdd = editorTypeAttr.NamedArguments().FirstOrDefault(x => string.Equals(x.Name(), "InplaceAdd")).ArgumentValue() as bool?;
                if (inplaceAdd == true)
                {
#if ISSOURCEGENERATOR
                    var lookupType = editorTypeAttr.ConstructorArguments().Select(x => x.Value()).OfType<ITypeSymbol>().FirstOrDefault();
#else
                    var lookupType = editorTypeAttr.ConstructorArguments().Select(x => x.Value()).OfType<TypeReference>().FirstOrDefault()?.Resolve();
#endif

                    if (lookupType != null)
                    {
                        var lookupKey = AutoLookupKeyFor(lookupType);
                        if (!string.IsNullOrEmpty(lookupKey))
                            yield return lookupKey;
                    }
                    else
                    {
                        var lookupKey = editorTypeAttr.ConstructorArguments().Select(x => x.Value()).OfType<string>().FirstOrDefault();
                        if (!string.IsNullOrEmpty(lookupKey))
                            yield return lookupKey;
                    }
                }
            }
        }
    }

    private ExternalType? FindTypeInLookup(ILookup<string, ExternalType> lookup, string key, string suffix, string? containingAssembly = null)
    {
        var type = lookup[key].FirstOrDefault() ??
            lookup[key + suffix].FirstOrDefault() ??
            lookup["Serenity." + key + suffix].FirstOrDefault() ??
            lookup["Serenity." + key].FirstOrDefault();

        if (type is not null)
            return type;

        foreach (var rootNamespace in RootNamespaces)
        {
            string wn = rootNamespace + "." + key;
            type = lookup[wn].FirstOrDefault() ??
                lookup[wn + suffix].FirstOrDefault();
            if (type != null)
                return type;
        }

        if (type is null && key.IndexOfAny(['.', ':']) >= 0)
            type = TryFindModuleType(key, containingAssembly);

        return type;
    }

    private TypeDefinition? GetBasedOnRowAndAnnotations(TypeDefinition type,
        out ILookup<string, PropertyDefinition>? basedOnByName,
        out List<AnnotationTypeInfo>? rowAnnotations)
    {
        TypeDefinition? basedOnRow = GetBasedOnRowType(type);

        rowAnnotations = basedOnRow != null ? GetAnnotationTypesFor(basedOnRow) : null;

        basedOnByName = null;
        if (basedOnRow != null)
        {
            basedOnByName = EnumerateProperties(basedOnRow).Where(TypingsUtils.IsPublicInstanceProperty)
                .ToLookup(x => x.Name);
        }

        return basedOnRow;
    }

    private static CustomAttribute? GetAttribute(TypeDefinition type, PropertyDefinition item, PropertyDefinition? basedOnField,
        TypeDefinition? basedOnRow, IEnumerable<AnnotationTypeInfo>? rowAnnotations, string ns, string name)
    {
        // the attributes of the property, then the ones of the members of the interfaces it implements, as the runtime has them
        var attr = TypingsUtils.FindAttr(item.GetAttributesWithInterfaces(type), ns, name);

        if (attr == null && rowAnnotations != null)
        {
            foreach (var annotationType in rowAnnotations)
            {
                if (!annotationType.PropertyByName.TryGetValue(item.Name, out PropertyDefinition? annotation))
                    continue;

                attr = TypingsUtils.FindAttr(annotation!.GetAttributesWithIntrinsic(), ns, name);
                if (attr != null)
                    return attr;
            }
        }

        if (attr == null && basedOnField != null)
            attr = TypingsUtils.FindAttr(basedOnField.GetAttributesWithInterfaces(basedOnRow!), ns, name);

        return attr;
    }

    /// <summary>
    /// Imports the client side rule classes of the custom validation rules of a property, i.e. the attributes deriving from
    /// ValidationRuleAttribute, on the form, on the field of the row, or on an annotation of it, so the forms that have them
    /// load them with themselves, instead of on demand. The type key of a rule class is the Key constant of its attribute,
    /// else the one it gives the constructor of its base, else the one of the convention of ValidationRuleAttribute.
    /// </summary>
    private void ReferenceValidationRuleTypes(TypeDefinition type, PropertyDefinition item, PropertyDefinition? basedOnField,
        TypeDefinition? basedOnRow, IEnumerable<AnnotationTypeInfo>? rowAnnotations, HashSet<(string group, string key)> referencedTypeKeys,
        List<(string group, string alias)> referencedTypeAliases)
    {
        var attributes = item.GetAttributesWithInterfaces(type).AsEnumerable();
        if (rowAnnotations != null)
            foreach (var annotationType in rowAnnotations)
                if (annotationType.PropertyByName.TryGetValue(item.Name, out PropertyDefinition? annotation))
                    attributes = attributes.Concat(annotation!.GetAttributesWithIntrinsic());
        if (basedOnField != null)
            attributes = attributes.Concat(basedOnField.GetAttributesWithInterfaces(basedOnRow!));

        foreach (var attr in attributes)
        {
            if (attr.AttributeType() is not { } attributeType ||
                !TypingsUtils.IsSubclassOf(attributeType, "Serenity.ComponentModel", "ValidationRuleAttribute"))
                continue;

            var ruleKey = TypingsUtils.GetAttributeKeyViaKeyConstant(attributeType) ??
                GetAttributeKeyViaBaseCtorCall(attributeType) ??
                GetConventionalValidationRuleKey(attributeType);

            if (string.IsNullOrEmpty(ruleKey) || !referencedTypeKeys.Add(("ValidationRule", ruleKey!)))
                continue;

            var ruleType = FindTypeInLookup(modularValidationRuleTypeByKey, ruleKey!, "ValidationRule", containingAssembly: null);
            if (ruleType != null)
                referencedTypeAliases.Add(("ValidationRule", ReferenceScriptType(ruleType)));
        }
    }

    /// <summary>
    /// Gets the type key of the rule class of a rule attribute by the convention of ValidationRuleAttribute.GetConventionalRule:
    /// its full name without the Validate prefix of its name and its Attribute suffix, with a ValidationRule suffix.
    /// </summary>
    private static string GetConventionalValidationRuleKey(TypeReference attributeType)
    {
        var name = attributeType.Name ?? "";
        if (name.EndsWith("Attribute", StringComparison.Ordinal))
            name = name[..^"Attribute".Length];
        if (name.StartsWith("Validate", StringComparison.Ordinal) && name.Length > "Validate".Length)
            name = name["Validate".Length..];

        var ns = attributeType.NamespaceOf();
        return (string.IsNullOrEmpty(ns) ? "" : ns + ".") + name + "ValidationRule";
    }

    private void TryReferenceEnumType(TypeReference? itemType, TypeReference? basedOnFieldType,
        HashSet<(string group, string key)> referencedTypeKeys,
        List<(string group, string alias)> referencedTypeAliases)
    {
        TypeDefinition? enumType = null;
        if (itemType != null)
            enumType = TypingsUtils.GetEnumTypeFrom(itemType);
        if (enumType is null && basedOnFieldType != null)
            enumType = TypingsUtils.GetEnumTypeFrom(basedOnFieldType);

        if (enumType is null)
            return;

        var enumKey = GetEnumKeyFor(enumType) ?? enumType.FullNameOf();
        if (!referencedTypeKeys.Add(("Enum", enumKey)))
            return;

        string? containingAssembly = GetAssemblyNameFor(enumType);
        if (containingAssembly is null or "" ||
            !assemblyNames.Contains(containingAssembly))
        {
            ExternalType? enumScriptType = TryFindModuleType(enumType.FullNameOf(), containingAssembly) ??
                TryFindModuleType(enumKey, containingAssembly);

            if (enumScriptType != null)
                referencedTypeAliases.Add(("Enum", ReferenceScriptType(enumScriptType)));
        }
        else
        {
            var enumName = ScriptNameFor(enumType);
            var moduleName = GetTypingFileNameFor(ScriptNamespaceFor(enumType), enumName);
            referencedTypeAliases.Add(("Enum", AddModuleImport(moduleName, enumName, external: false)));
        }
    }

    private void GenerateForm(TypeDefinition type, CustomAttribute formScriptAttribute,
        string identifier)
    {
        var codeNamespace = ScriptNamespaceFor(type);

        cw.Indented("export interface ");
        sb.Append(identifier);

        var propertyNames = new List<string>();
        var propertyTypes = new List<string>();
        var referencedTypeKeys = new HashSet<(string group, string key)>();
        var referencedTypeAliases = new List<(string group, string alias)>();
        var basedOnRow = GetBasedOnRowAndAnnotations(type, out var basedOnByName, out var rowAnnotations);

        cw.InBrace(delegate
        {
            foreach (var item in type.PropertiesOf())
            {
                if (!TypingsUtils.IsPublicInstanceProperty(item))
                    continue;

                PropertyDefinition? basedOnField = null;
                if (basedOnByName != null)
                    basedOnField = basedOnByName[item.Name].FirstOrDefault();

                if (GetAttribute(type, item, basedOnField, basedOnRow, rowAnnotations, "Serenity.ComponentModel", "IgnoreUIFieldAttribute") != null ||
                    GetAttribute(type, item, basedOnField, basedOnRow, rowAnnotations, "Serenity.ComponentModel", "TransformIgnoreAttribute") != null)
                    continue;

                var editorTypeAttr = GetAttribute(type, item, basedOnField, basedOnRow, rowAnnotations, "Serenity.ComponentModel", "EditorTypeAttribute");
                var editorTypeKey = GetEditorTypeKeyFrom(item.PropertyType(), basedOnField?.PropertyType(), editorTypeAttr);

                ExternalType? editorScriptType = null;

                editorScriptType = FindTypeInLookup(modularEditorTypeByKey, editorTypeKey!, "Editor", containingAssembly: null);

                foreach (var typeKey in GetDialogTypeKeyRefs(editorTypeAttr))
                {
                    if (!referencedTypeKeys.Add(("Dialog", typeKey)))
                        continue;

                    var dialogType = FindTypeInLookup(modularDialogTypeByKey, typeKey, "Dialog", containingAssembly: null);
                    if (dialogType != null)
                        referencedTypeAliases.Add(("Dialog", ReferenceScriptType(dialogType)));
                }

                TryReferenceEnumType(item.PropertyType(), basedOnField?.PropertyType(), referencedTypeKeys, referencedTypeAliases);
                ReferenceValidationRuleTypes(type, item, basedOnField, basedOnRow, rowAnnotations, referencedTypeKeys, referencedTypeAliases);

                if (editorScriptType is null)
                {
                    foreach (var rootNamespace in RootNamespaces)
                    {
                        string wn = rootNamespace + "." + editorTypeKey;

                        if (rootNamespace == "Serenity" &&
                            (editorScriptType = (GetScriptType(wn + "Editor") ?? GetScriptType(wn))) != null)
                            break;

                        if ((editorScriptType = (GetScriptType(wn) ?? GetScriptType(wn + "Editor"))) != null)
                            break;
                    }
                }

                if (editorScriptType == null &&
                    (editorScriptType = (GetScriptType(editorTypeKey) ?? GetScriptType(editorTypeKey + "Editor"))) == null)
                {
                    editorScriptType = GetScriptType("@serenity-is/corelib:Widget");
                    if (editorScriptType is null)
                        continue;
                }

                var editorFullName = ReferenceScriptType(editorScriptType);
                var editorShortName = editorFullName;

                propertyNames.Add(item.Name);
                propertyTypes.Add(editorShortName);

                cw.Indented(item.Name);
                sb.Append(": ");
                sb.Append(editorFullName);
                sb.AppendLine(";");
            }
        });

        sb.AppendLine();
        cw.Indented("export class ");
        sb.Append(identifier);

        var prefixedContext = ImportFromCorelib("PrefixedContext");
        sb.Append($" extends {prefixedContext}");

        cw.InBrace(delegate
        {
            cw.Indented("static readonly formKey = '");
            var key = formScriptAttribute.ConstructorArguments() != null &&
                formScriptAttribute.ConstructorArguments().Count > 0 ? formScriptAttribute.ConstructorArguments()[0].Value as string : null;

            if (key is null && formScriptAttribute.NamedArguments().FirstOrDefault(x => string.Equals(x.Name(), "Value")) is { } namedArg)
            {
                key = namedArg.ArgumentValue() as string;
            }

            if (key == null && formScriptAttribute.NamedArguments() != null && 
                formScriptAttribute.NamedArguments()
                    .FirstOrDefault(x => string.Equals(x.Name(), "InferKey")) is { } inferArg && 
                    inferArg.ArgumentValue() is true)
            {
                key = AutoFormOrColumnsKeyFor(type);
            }

            key ??= type.FullNameOf();

            sb.Append(key);
            sb.AppendLine("';");

            if (propertyNames.Count > 0)
            {
                cw.IndentedLine("declare private static init: boolean;");
                sb.AppendLine();
                cw.Indented("constructor(...args: ConstructorParameters<typeof PrefixedContext>)");
                cw.InBrace(delegate
                {
                    cw.IndentedLine("super(...args);");
                    sb.AppendLine();
                    cw.Indented("if (!");
                    sb.Append(identifier);
                    sb.Append(".init)");

                    cw.InBrace(delegate
                    {
                        cw.Indented(identifier);
                        sb.AppendLine(".init = true;");
                        sb.AppendLine();
                        var initFormType = ImportFromCorelib("initFormType");
                        cw.Indented($"{initFormType}(");

                        sb.Append(identifier);
                        sb.AppendLine(", [");
                        cw.Block(delegate
                        {
                            for (var i = 0; i < propertyNames.Count; i++)
                            {
                                if (i > 0)
                                    sb.AppendLine(",");

                                cw.Indented("'");
                                sb.Append(propertyNames[i]);
                                sb.Append("', ");
                                var typeName = propertyTypes[i];
                                SplitGenericArguments(ref typeName);
                                sb.Append(typeName);
                            }

                            sb.AppendLine();
                        });
                        cw.IndentedLine("]);");
                    });
                });
            }
        });

        if (referencedTypeAliases.Count != 0)
        {
            sb.AppendLine();
            var otherTypes = referencedTypeAliases.Where(x => x.group != "Dialog");
            if (otherTypes.Any())
                sb.AppendLine($"[" + string.Join(", ", otherTypes.Select(x => x.alias)) + "]; // referenced types");

            var dialogTypes = referencedTypeAliases.Where(x => x.group == "Dialog");
            if (dialogTypes.Any())
                sb.AppendLine($"queueMicrotask(() => [" + string.Join(", ", dialogTypes.Select(x => x.alias)) + "]); // referenced dialogs");
        }

        RegisterGeneratedType(codeNamespace, identifier, typeOnly: false);
    }

    private static TypeDefinition? GetBasedOnRowType(TypeDefinition type)
    {
        var basedOnRowAttr = TypingsUtils.GetAttr(type, "Serenity.ComponentModel", "BasedOnRowAttribute");
        if (basedOnRowAttr != null &&
            basedOnRowAttr.ConstructorArguments().Count > 0 &&
            basedOnRowAttr.ConstructorArguments()[0].Type?.FullNameOf() == "System.Type")
            return (basedOnRowAttr.ConstructorArguments[0].Value as TypeReference)!.Resolve();
        return null;
    }

    /// <summary>
    /// The last parts of the namespaces that are never part of the name of a module, the same as
    /// ModuleAttribute.NamespaceSuffixes of Serenity.Net.Core.
    /// </summary>
    private static readonly string[] ModuleNamespaceSuffixes = [".Columns", ".Endpoints", ".Entities", ".Enums",
        ".Forms", ".Lookups", ".Pages", ".Repositories", ".RequestHandlers", ".Scripts"];

    private string AutoFormOrColumnsKeyFor(TypeDefinition type)
    {
        string? module = GetModuleKeyForType(type) ??
            (GetBasedOnRowType(type) is { } basedOnRow ? GetModuleKeyForType(basedOnRow) : null);

        if (module is null)
        {
            // as ModuleAttribute.AutoModuleFor does at runtime
            module = type.NamespaceOf() ?? "";

            foreach (var suffix in ModuleNamespaceSuffixes)
            {
                if (module.EndsWith(suffix, StringComparison.Ordinal))
                {
                    module = module[..^suffix.Length];
                    break;
                }
            }

            var idx = module.IndexOf('.');
            if (idx >= 0)
                module = module[(idx + 1)..];
        }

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