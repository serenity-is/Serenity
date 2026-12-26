namespace Serenity.CodeGeneration;

public partial class ClientTypesGenerator
{
    internal static string? GetMemberTypeName(string? typeName, out bool isValueType)
    {
        isValueType = false;
        if (typeName is null or "")
            return "object";

        switch (typeName)
        {
            case "number": isValueType = true; return "double";
            case "string": return "string";
            case "Date": return "DateTime";
            case "boolean": isValueType = true;  return "bool";
        }

        var nullablePrefix = "System.Nullable`1";
        bool nullable = typeName.StartsWith(nullablePrefix, StringComparison.Ordinal);
        if (nullable)
            typeName = typeName.Substring(nullablePrefix.Length + 1,
                typeName.Length - nullablePrefix.Length - 2);

        var systemType = Type.GetType(typeName);
        if (systemType == null)
            return "object";

        isValueType = systemType.IsValueType;

        if (typeName.StartsWith("System.", StringComparison.Ordinal))
        {
            var shortName = typeName[7..];
            return CodeWriter.ToCSKeyword(shortName) ?? shortName;
        }

        return typeName;
    }

    private void GenerateOptionMembers(ExternalType type, HashSet<string>? skip)
    {
        var options = GetOptionMembers(type);

        // the key of the editor or formatter is a constant with this name
        var usedNames = new HashSet<string>(StringComparer.Ordinal) { "Key" };

        foreach (var option in options.Values)
        {
            if (skip != null &&
                skip.Contains(option.Name!))
                continue;

            var typeName = GetMemberTypeName(option.Type, out var isValueType);

            string jsName = option.Name ?? "";
            string optionName = option.Name ?? "";
            if (option is ExternalMethod emo && emo.Arguments?.Count == 1)
            {
                if (jsName.StartsWith("set_", StringComparison.Ordinal))
                {
                    jsName = jsName[4..];
                    optionName = optionName[4..];
                }

                typeName = GetMemberTypeName(emo.Arguments[0].Type, out _);
            }

            // e.g. 'data-x', which can't be a property, or ID when there is an option named id
            var propertyName = TranslateJSPropertyName(optionName);
            if (!CSharpSyntaxRules.IsValidIdentifier(propertyName, ignoreKeywords: true) ||
                !usedNames.Add(propertyName))
                continue;

            if (NullableRefTypes &&
                !isValueType &&
                typeName is { Length: > 0 } &&
                !typeName.EndsWith('?'))
                typeName += '?';

                sb.AppendLine();
            if (!OmitComments)
                cw.IndentedLine($"/// <summary>Gets or sets the <c>{jsName}</c> option.</summary>");
            cw.Indented("public ");
            sb.Append(typeName);
            sb.Append(' ');
            sb.AppendLine(CSharpSyntaxRules.EscapeIfKeyword(propertyName));

            cw.InBrace(() =>
            {
                cw.Indented("get { return GetOption<");
                sb.Append(typeName);
                sb.Append(">(\"");
                sb.Append(jsName);
                sb.AppendLine("\"); }");
                cw.Indented("set { SetOption(\"");
                sb.Append(jsName);
                sb.AppendLine("\", value); }");
            });
        }
    }

    private void AddOptionMembers(SortedDictionary<string, ExternalMember> dict,
        ExternalType? fromType, ExternalType? optionsType, bool isOptions)
    {
        List<ExternalMember> members = [];

        if (optionsType == null)
            return;

        if (optionsType.Interfaces != null &&
            (optionsType.IsIntersectionType == true || optionsType.IsInterface == true) &&
            optionsType.Name != "LookupEditorOptions" &&
            optionsType.Name != "ServiceLookupEditorOptions")
        {
            foreach (var intersectedTypeName in optionsType.Interfaces)
            {
                var intersectedType = GetScriptTypeFrom(fromType ?? optionsType, intersectedTypeName);
                if (intersectedType != null)
                {
                    AddOptionMembers(dict, fromType, intersectedType, true);
                }
            }
        }

        if (optionsType.Fields != null)
            members.AddRange(optionsType.Fields);

        if (optionsType.Methods != null)
            members.AddRange(optionsType.Methods.Where(x => x.Arguments?.Count == 1));

        foreach (var member in members)
        {
            if (dict.ContainsKey(member.Name!))
                continue;

            if (IsComplexMemberTypeName(member.Type))
                continue;

            if (!isOptions &&
                (member.Attributes == null ||
                 !member.Attributes.Any(x =>
                    x.Type == "System.ComponentModel.DisplayNameAttribute" ||
                    x.Type == "Serenity.ComponentModel.DisplayTextAttribute" ||
                    x.Type == "Serenity.OptionAttribute" ||
                    x.Type == "Serenity.Decorators.option" ||
                    x.Type == "Decorators.option" ||
                    x.Type == "option" ||
                    x.Type == "@serenity-is/corelib:Decorators.option" ||
                    x.Type == "Serenity.Decorators.displayName")))
                continue;

            dict[member.Name!] = member;
        }
    }

    private static readonly HashSet<string> PossibleNodeArguments = [
        "jQueryApi.jQueryObject",
        "JQuery",
        "HTMLElement",
        "JQuery | HTMLElement",
        "WidgetNode",
        "jQueryLike",
        "jQueryInstance"
    ];


    private ExternalType? GetOptionsTypeFor(ExternalType type)
    {
        if (type is null)
            return null;
        var constructors = type.Methods?.Where(x => x.IsConstructor == true) ?? [];
        var argument = constructors.Where(x => x.Arguments != null)
            .SelectMany(x => x.Arguments!.Where(x => !PossibleNodeArguments.Contains(x.Type!)))
            .FirstOrDefault();

        ExternalType? optionsType = null;
        if (argument != null)
        {
            optionsType = GetScriptTypeFrom(type, argument.Type);
            if (!string.IsNullOrEmpty(argument.GenericArguments) &&
                (argument.Type == "@serenity-is/corelib:WidgetProps" ||
                 argument.Type == "Serenity.WidgetProps" ||
                 argument.Type == "@serenity-is/corelib:EditorProps" ||
                 argument.Type == "Serenity.EditorProps" ||
                 argument.Type == "WidgetProps" ||
                 argument.Type == "EditorProps"))
            {
                var genericParam = type.GenericParameters?.FirstOrDefault(x => x.Name == argument.GenericArguments);
                if (genericParam != null)
                {
                    if (!string.IsNullOrEmpty(genericParam.Default))
                        optionsType = GetScriptTypeFrom(type, genericParam.Default);
                    if (optionsType != null)
                        return optionsType;
                    return !string.IsNullOrEmpty(genericParam.Extends) ?
                        GetScriptTypeFrom(type, genericParam.Extends) : null;
                }
                else
                {
                    optionsType = GetScriptTypeFrom(optionsType ?? type, argument.GenericArguments) ??
                        GetScriptTypeFrom(type, argument.GenericArguments) ??
                        optionsType;
                }
            }

            return optionsType;
        }

        if (!constructors.Any())
        {
            var genericParams = type.GenericParameters?.Where(x => !string.IsNullOrEmpty(x.Default) ||
                !string.IsNullOrEmpty(x.Extends))?.ToArray();
            if (genericParams != null && genericParams.Length > 0)
            {
                ExternalGenericParameter? genericParam = null;
                foreach (var candidate in PropsParamCandidates)
                {
                    if ((genericParam = genericParams.FirstOrDefault(x => x.Name == candidate)) != null)
                        break;
                }
                genericParam ??= genericParams.FirstOrDefault(x => x.Name != "TItem");

                if (genericParam != null)
                {
                    if (!string.IsNullOrEmpty(genericParam.Default))
                        optionsType = GetScriptTypeFrom(type, genericParam.Default);
                    if (optionsType != null)
                        return optionsType;
                    return !string.IsNullOrEmpty(genericParam.Extends) ?
                        GetScriptTypeFrom(type, genericParam.Extends) : null;
                }
            }

            if ((type = GetBaseType(type)!) != null)
                return GetOptionsTypeFor(type);
        }

        return null;
    }

    static readonly string[] PropsParamCandidates = ["P", "Props", "TProps", "TOptions", "TParams"];

    private SortedDictionary<string, ExternalMember> GetOptionMembers(ExternalType type)
    {
        var result = new SortedDictionary<string, ExternalMember>();
        var optionsType = GetOptionsTypeFor(type);
        if (optionsType != null)
            AddOptionMembers(result, type, optionsType, isOptions: true);
        
        int loop = 0;
        do
        {
            if (type.Namespace?.StartsWith("System", StringComparison.Ordinal) == true)
                break;

            AddOptionMembers(result, type, type, isOptions: false);
        }
        while ((type = GetBaseType(type)!) != null && loop++ < 100);

        return result;
    }

    protected static bool IsComplexMemberTypeName(string? type)
    {
        return (type?.StartsWith("System.Func`", StringComparison.Ordinal) == true ||
            type?.StartsWith("System.Action`", StringComparison.Ordinal) == true ||
            type == "System.Delegate" ||
            type?.Contains("System.TypeOption", StringComparison.Ordinal) == true ||
            type == "Function");
    }
}
