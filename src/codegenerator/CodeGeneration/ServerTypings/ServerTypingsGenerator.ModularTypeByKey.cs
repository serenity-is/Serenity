namespace Serenity.CodeGeneration;

public partial class ServerTypingsGenerator
{
    protected ILookup<string, ExternalType> modularEditorTypeByKey = null!;
    protected ILookup<string, ExternalType> modularFormatterTypeByKey = null!;
    protected ILookup<string, ExternalType> modularDialogTypeByKey = null!;
    protected ILookup<string, ExternalType> modularValidationRuleTypeByKey = null!;
    protected ILookup<string, ExternalType> modularRecordViewTypeByKey = null!;

    protected void InitModularTypeByKey()
    {
        static string? fixRegName(ExternalType type, string? text)
        {
            if (text != null && text[^1] == '.' && type?.Name is { Length: > 0 })
                return text + type.Name;

            return text;
        }

        static (string?, string?) extractTypeNameViaTypeInfo(ExternalType type)
        {
            var field = type.Fields?.FirstOrDefault(x =>
                x.IsStatic == true &&
                x.Value is string &&
                x.Name == "[Symbol.typeInfo]" &&
                x.Type?.EndsWith("TypeInfo", StringComparison.Ordinal) == true);
            return (fixRegName(type, field?.Value as string), field?.Type);
        }

        modularEditorTypeByKey = TSTypes.Values.Select(type =>
        {
            if (type.IsAbstract != true &&
                type.IsInterface != true &&
                type.IsEnum != true &&
                !string.IsNullOrEmpty(type.Module))
            {
                if (extractTypeNameViaTypeInfo(type) is var (tiKey, tiType) &&
                    !string.IsNullOrEmpty(tiKey) &&
                    tiType == "EditorTypeInfo")
                    return (key: tiKey, type);

                if (type.SourceFile?.EndsWith(".d.ts", StringComparison.Ordinal) == true &&
                    (HasBaseType(type, ClientTypesGenerator.EditorBaseClasses) ||
                     (HasBaseType(type, "@serenity-is/corelib:Widget", "Widget") &&
                      type.Name?.EndsWith("Editor", StringComparison.Ordinal) == true)))
                {
                    return (key: type.Name, type);
                }

                if (type.Attributes != null)
                {
                    foreach (var attr in type.Attributes)
                    {
                        if (attr.Type is not null &&
                            (attr.Type == "registerEditor" ||
                             attr.Type.EndsWith(".registerEditor", StringComparison.Ordinal)) &&
                            attr.Arguments?.Count > 0 &&
                            attr.Arguments[0]?.Value is string key &&
                            !string.IsNullOrEmpty(key))
                            return (key: fixRegName(type, key), type);
                    }
                }
            }

            return (null!, type);
        }).Where(x => x.key != null)
            .ToLookup(x => x.key!, x => x.type);

        modularFormatterTypeByKey = TSTypes.Values.Select(type =>
        {
            if (type.IsAbstract != true &&
                type.IsEnum != true &&
                type.IsInterface != true &&
                !string.IsNullOrEmpty(type.Module))
            {
                if (extractTypeNameViaTypeInfo(type) is var (tiKey, tiType) &&
                    !string.IsNullOrEmpty(tiKey) &&
                    tiType == "FormatterTypeInfo")
                    return (key: tiKey, type);

                if (type.SourceFile?.EndsWith(".d.ts", StringComparison.Ordinal) == true &&
                    type.Interfaces != null &&
                    type.Interfaces.Any(x => x == "ISlickFormatter" ||
                        x?.EndsWith(".ISlickFormatter", StringComparison.Ordinal) == true))
                {
                    return (key: type.Name, type);
                }

                if (type.Attributes != null)
                {
                    foreach (var attr in type.Attributes)
                    {
                        if (attr.Type is not null &&
                            (attr.Type == "registerFormatter" ||
                             attr.Type.EndsWith(".registerFormatter", StringComparison.Ordinal)) &&
                            attr.Arguments?.Count > 0 &&
                            attr.Arguments[0]?.Value is string key &&
                            !string.IsNullOrEmpty(key))
                            return (key: fixRegName(type, key), type);
                    }
                }
            }

            return (null!, type);
        }).Where(x => x.key != null)
            .ToLookup(x => x.key!, x => x.type);

        // the rule classes, which register by this.registerRule(...), i.e. a RuleTypeInfo
        modularValidationRuleTypeByKey = TSTypes.Values.Select(type =>
        {
            if (type.IsAbstract != true &&
                type.IsInterface != true &&
                type.IsEnum != true &&
                !string.IsNullOrEmpty(type.Module) &&
                extractTypeNameViaTypeInfo(type) is var (tiKey, tiType) &&
                !string.IsNullOrEmpty(tiKey) &&
                tiType == "RuleTypeInfo")
                return (key: tiKey, type);

            return (null!, type);
        }).Where(x => x.key != null)
            .ToLookup(x => x.key!, x => x.type);

        // the record view classes, which register by this.registerRecordView(...), i.e. a RecordViewTypeInfo
        modularRecordViewTypeByKey = TSTypes.Values.Select(type =>
        {
            if (type.IsAbstract != true &&
                type.IsInterface != true &&
                type.IsEnum != true &&
                !string.IsNullOrEmpty(type.Module) &&
                extractTypeNameViaTypeInfo(type) is var (tiKey, tiType) &&
                !string.IsNullOrEmpty(tiKey) &&
                tiType == "RecordViewTypeInfo")
                return (key: tiKey, type);

            return (null!, type);
        }).Where(x => x.key != null)
            .ToLookup(x => x.key!, x => x.type);

        modularDialogTypeByKey = TSTypes.Values.Select(type =>
        {
            // add dialog base class / IDialog / dialogOpen check?
            if (type.IsAbstract != true &&
                type.IsEnum != true &&
                type.IsInterface != true &&
                !string.IsNullOrEmpty(type.Module))
            {
                if (extractTypeNameViaTypeInfo(type) is var (tiKey, tiType) &&
                    !string.IsNullOrEmpty(tiKey) &&
                    tiType == "ClassTypeInfo")
                    return (key: tiKey, type);

                if (type.Attributes != null)
                {
                    foreach (var attr in type.Attributes)
                    {
                        if (attr.Type is not null &&
                            (attr.Type == "registerClass" ||
                             attr.Type.EndsWith(".registerClass", StringComparison.Ordinal)) &&
                            attr.Arguments?.Count > 0 &&
                            attr.Arguments[0]?.Value is string key &&
                            !string.IsNullOrEmpty(key))
                            return (key: fixRegName(type, key), type);
                    }
                }
            }

            return (null!, type);
        }).Where(x => x.key != null)
            .ToLookup(x => x.key!, x => x.type);
    }


    protected ExternalType? TryFindModuleType(string fullName, string? containingAssembly)
    {
        var nonGeneric = fullName;
        var genericIdx = nonGeneric.IndexOf('`', StringComparison.Ordinal);
        if (genericIdx >= 0)
            nonGeneric = nonGeneric[..genericIdx];

        ExternalType? scriptType;
        if (nonGeneric.Contains(':'))
        {
            scriptType = GetScriptType(nonGeneric);
            if (scriptType != null)
                return scriptType;
        }

        string ns = "";
        var dotIdx = nonGeneric.LastIndexOf('.');
        if (dotIdx >= 0)
        {
            ns = nonGeneric[0..dotIdx];
            nonGeneric = nonGeneric[(dotIdx + 1)..];
        }

        if (containingAssembly is { Length: > 0 })
        {
            if (SerenityNetAssemblies.Contains(containingAssembly))
            {
                if ((scriptType = GetScriptType("@serenity-is/corelib:" + nonGeneric)) != null)
                    return scriptType; 
            }
            else
            {
                foreach (var pkgName in GetPossiblePackageNames(containingAssembly))
                {
                    if ((scriptType = GetScriptType(pkgName + ":" + nonGeneric)) != null)
                        return scriptType;
                }
            }
        }

        if (ns == null)
            return null;

        if (ns.StartsWith("Serenity.", StringComparison.OrdinalIgnoreCase) &&
            (scriptType = GetScriptType("@serenity-is/" + ns[9..].ToLowerInvariant() + ":" + nonGeneric)) != null)
            return scriptType;

        if (ns.Equals("Serenity", StringComparison.OrdinalIgnoreCase))
        {
            foreach (var moduleColon in CommonSerenityModulesColon)
            {
                if ((scriptType = GetScriptType(moduleColon + nonGeneric)) != null)
                    return scriptType;
            }
        }

        if ((scriptType = GetScriptType(ns.ToLowerInvariant() + ":" + nonGeneric)) != null)
            return scriptType;

        return null;
    }

    private IEnumerable<string> GetPossiblePackageNames(string asmName)
    {
        if (string.IsNullOrEmpty(asmName))
            yield break;

        asmName = asmName.ToLowerInvariant();

        if (AssemblyToPackageName.TryGetValue(asmName, out var pkgName) && 
            !string.IsNullOrEmpty(pkgName))
        {
            yield return pkgName;
        }

        if (asmName.StartsWith("serenity.", StringComparison.Ordinal))
            yield return "@serenity-is/" + asmName[9..];

        if (asmName.StartsWith("serenity.net.", StringComparison.Ordinal))
            yield return "@serenity-is/" + asmName[12..];

        var dotIdx = asmName.IndexOf('.');
        if (dotIdx > 0)
            yield return "@" + asmName[0..dotIdx] + "/" + asmName[(dotIdx + 1)..];

        yield return asmName;
    }

    private static readonly string[] CommonSerenityModulesColon = [
        "@serenity-is/corelib:",
        "@serenity-is/extensions:",
        "@serenity-is/pro.extensions:",
    ];

    private static readonly HashSet<string> SerenityNetAssemblies = new([
        "Serenity.Net.Core",
        "Serenity.Net.Services",
        "Serenity.Net.Web"
    ], StringComparer.OrdinalIgnoreCase);
}