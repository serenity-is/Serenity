namespace Serenity.CodeGeneration;

public abstract class CodeGeneratorBase
{
    protected List<GeneratedSource> generatedCode = null!;
    protected StringBuilder sb;
    protected CodeWriter cw;
    private readonly Dictionary<string, ExternalType> tsTypes;
    private static readonly char[] genericSep = ['€'];

    public IDictionary<string, ExternalType> TSTypes => tsTypes;
    public HashSet<string> RootNamespaces { get; private set; }

    public CodeGeneratorBase()
    {
        sb = new StringBuilder(4096);
        cw = new CodeWriter(sb, 4)
        {
            GlobalUsings = GlobalUsings
        };

        RootNamespaces = ["Serenity"];
        tsTypes = [];
    }

    public bool FileScopedNamespaces
    {
        get => cw.FileScopedNamespaces;
        set => cw.FileScopedNamespaces = value;
    }

    public readonly HashSet<string> GlobalUsings = [];

    public string? NullableProp { get; set; }

    /// <summary>
    /// Gets a value indicating whether nullable annotations should be emitted for
    /// reference types. This is true for both `enable` and `annotations` values of
    /// the Nullable MSBuild property, so that generated code is annotation correct
    /// even when warnings are not enabled yet.
    /// </summary>
    public bool NullableRefTypes => NullableProp is "enable" or "annotations";

    /// <summary>
    /// Gets the nullable directive that should be emitted at the top of a
    /// transformed / generated file. For `enable` this is `enable`, for
    /// `annotations` this is `enable annotations` (enables the annotation
    /// context without turning on nullable warnings). Otherwise null.
    /// </summary>
    public string? NullableDirective => NullableProp switch
    {
        "enable" => "enable",
        "annotations" => "enable annotations",
        _ => null
    };

    protected string AppendNullableQuote(string type, bool isValueType)
    {
        if ((!isValueType && !NullableRefTypes) || (type != null && type.EndsWith('?')))
            return type;

        return type + "?";
    }

    protected virtual void Reset()
    {
        sb.Clear();
        generatedCode = [];
    }

    protected void ResetCodeWriter()
    {
        sb.Clear();
        cw.LocalUsings?.Clear();
        cw.CurrentNamespace = null;
    }

    protected virtual void AddFile(string filename)
    {
        var text = cw.ToString();
        generatedCode.Add(new GeneratedSource(filename, text));
        ResetCodeWriter();
    }

    public void AddTSType(ExternalType type)
    {
        tsTypes[type.FullName] = type;
    }

    /// <summary>
    /// Gets the classes of the current project that directly implement the <c>LazyLoadInclude</c>
    /// marker of corelib, with the keys they are registered with, and the enums registered with the
    /// <c>lazyLoadInclude</c> option, with their enum keys, ordered by key.
    /// </summary>
    protected List<(string Key, ExternalType Type)> GetLazyLoadTypes()
    {
        return [.. TSTypes.Values
            .Where(type => type.IsAbstract != true &&
                type.IsInterface != true &&
                type.Module?.StartsWith('/') == true &&
                (type.IsEnum == true ? GetLazyEnumRegistration(type) != null :
                type.Interfaces?.Any(x => x == "LazyLoadInclude" ||
                    x?.EndsWith(":LazyLoadInclude", StringComparison.Ordinal) == true) == true))
            .Select(type => (Key: (type.IsEnum == true ? GetLazyEnumKey(type) : GetRegistrationKey(type))!, Type: type))
            .Where(x => !string.IsNullOrEmpty(x.Key))
            .GroupBy(x => x.Key)
            .Select(x => x.First())
            .OrderBy(x => x.Key, StringComparer.Ordinal)];
    }

    /// <summary>
    /// The <c>registerEnum</c> attribute that the type lister gives an enum registered with the <c>lazyLoadInclude</c> option.
    /// </summary>
    private static ExternalAttribute? GetLazyEnumRegistration(ExternalType type)
    {
        return type.Attributes?.FirstOrDefault(x => x.Type == "registerEnum" &&
            x.Arguments?.Any(a => a.Name == "lazyLoadInclude") == true);
    }

    /// <summary>
    /// The key a lazy loaded enum is loaded by, its enum key, which enum editors and formatters ask for.
    /// </summary>
    private static string? GetLazyEnumKey(ExternalType type)
    {
        return GetLazyEnumRegistration(type)?.Arguments?.FirstOrDefault(x => x.Name == "enumKey")?.Value as string;
    }

    private static string? GetRegistrationKey(ExternalType type)
    {
        var key = type.Fields?.FirstOrDefault(x =>
                x.IsStatic == true &&
                x.Value is string &&
                x.Name == "[Symbol.typeInfo]" &&
                x.Type?.EndsWith("TypeInfo", StringComparison.Ordinal) == true)?.Value as string ??
            type.Attributes?.FirstOrDefault(x =>
                x.Arguments?.Count > 0 &&
                x.Type is not null &&
                x.Type.Split('.').Last() is "registerClass" or "registerEditor" or "registerFormatter")?
                .Arguments![0]?.Value as string;

        return key is { Length: > 0 } && key[^1] == '.' ? key + type.Name : key;
    }

    public void AddBuiltinTSTypes()
    {
        foreach (var type in BuiltinTSTypes.All)
            AddTSType(type);
    }

    protected ExternalType? GetScriptType(string? fullName, bool fallback = true)
    {
        if (fullName is null or "")
            return null;

        if (tsTypes.TryGetValue(fullName, out ExternalType? type))
            return type;

        if (fallback &&
            fullName.StartsWith("@serenity-is/corelib:", StringComparison.Ordinal))
        {
            var name = fullName[9..];
            if (tsTypes.TryGetValue(name, out type))
                return type;
        }

        return null;
    }

    protected static string[] SplitGenericArguments(ref string typeName)
    {
        if (!typeName.Contains('<'))
            return [];

        var pos = typeName.IndexOf('<');
        var last = typeName.LastIndexOf('>');
        if (pos >= 0 && last > pos)
        {
            char[] c = typeName.Substring(pos + 1, last - pos - 1).ToCharArray();
            typeName = typeName[..pos];

            int nestingLevel = 0;
            for (int i = 0; i < c.Length; i++)
            {
                if (c[i] == '<')
                    nestingLevel++;
                else if (c[i] == '>')
                    nestingLevel--;
                else if ((c[i] == ',') && (nestingLevel == 0))
                    c[i] = '€';
            }

            return new string(c).Split(genericSep);
        }
        else
            return [];
    }

    protected string? RemoveRootNamespace(string? ns, string? name)
    {
        name ??= "";

        if (!string.IsNullOrEmpty(ns))
            name = ns + "." + name;

        foreach (var rn in RootNamespaces)
        {
            if (name.StartsWith(rn + ".", StringComparison.Ordinal))
                return name[(rn.Length + 1)..];
        }

        return name;
    }

    protected static string TranslateJSPropertyName(string jsName)
    {
        if (string.IsNullOrEmpty(jsName))
            return jsName;

        if (char.IsLower(jsName[0]))
        {
            if (jsName == "id")
                return "ID";

            return char.ToUpperInvariant(jsName[0]) + jsName[1..];
        }

        return jsName;
    }

    protected static string? GetBaseTypeName(ExternalType type)
    {
        var baseType = type.BaseType;

        if (baseType is null or "")
            return null;

        SplitGenericArguments(ref baseType);
        return baseType;
    }

    protected ExternalType? GetBaseType(ExternalType type)
    {
        return GetScriptType(GetBaseTypeName(type));
    }

    protected ExternalType? GetScriptTypeFrom(ExternalType fromType, string? typeName)
    {
        if (typeName == null)
            return null;

        if (typeName.StartsWith('[') && typeName.EndsWith(']'))
        {
            return new ExternalType
            {
                Name = typeName,
                IsInterface = true,
                IsDeclaration = true,
                Interfaces = Newtonsoft.Json.JsonConvert.DeserializeObject<List<string>>(typeName),
                IsIntersectionType = true
            };
        }

        if (typeName.StartsWith('{') && typeName.EndsWith('}'))
        {
            return new ExternalType
            {
                Name = typeName,
                IsInterface = true,
                IsDeclaration = true,
                Fields = [.. (Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(typeName) ?? [])
                    .Select(x => new ExternalMember
                    {
                        Name = x.Key,
                        Type = x.Value
                    })]
            };
        }

        var ns = fromType.Namespace;
        var scriptType = GetScriptType(typeName);
        if (scriptType != null)
            return scriptType;

        if (!string.IsNullOrEmpty(fromType.Module) &&
            typeName?.IndexOf(':') < 0)
        {
            var moduleTypeName = fromType.Module + ":" + typeName;
            scriptType = GetScriptType(moduleTypeName);
            if (scriptType != null)
                return scriptType;
        }

        if (ns != null)
        {
            var nsParts = ns.Split('.');
            for (var i = nsParts.Length; i > 0; i--)
            {
                var prefixed = string.Join(".", nsParts.Take(i)) + '.' + typeName;
                scriptType = GetScriptType(prefixed);
                if (scriptType != null)
                    return scriptType;
            }
        }

        return null;
    }

    protected bool HasBaseType(ExternalType? type, params string[] typeNames)
    {
        int loop = 0;

        while (type != null)
        {
            if (loop++ > 100)
                break;

            var baseTypeName = GetBaseTypeName(type);
            if (typeNames.Contains(baseTypeName, StringComparer.Ordinal))
                return true;

            var ns = type.Namespace;
            var baseType = GetScriptType(baseTypeName);

            if (baseType == null &&
                !string.IsNullOrEmpty(type.Module) &&
                baseTypeName?.IndexOf(':') < 0)
            {
                var moduleBaseTypeName = type.Module + ":" + baseTypeName;
                if (typeNames.Contains(moduleBaseTypeName, StringComparer.Ordinal))
                    return true;

                baseType = GetScriptType(moduleBaseTypeName);
            }

            if (baseType == null && ns != null)
            {
                var nsParts = ns.Split('.');
                for (var i = nsParts.Length; i > 0; i--)
                {
                    var prefixed = string.Join(".", nsParts.Take(i)) + '.' + baseTypeName;
                    if (typeNames.Contains(prefixed, StringComparer.Ordinal))
                        return true;
                    baseType = GetScriptType(prefixed);
                    if (baseType != null)
                        break;
                }
            }

            type = baseType;
        }
        ;

        return false;
    }

    protected ExternalAttribute? GetAttribute(ExternalType type, bool inherited, params string[] attributeNames)
    {
        var attr = type.Attributes?.FirstOrDefault(x => attributeNames.Contains(x.Type, StringComparer.Ordinal));
        if (attr != null)
            return attr;

        if (!inherited)
            return null;

        int loop = 0;
        while ((type = GetBaseType(type)!) != null)
        {
            attr = type.Attributes?.FirstOrDefault(x => attributeNames.Contains(x.Type, StringComparer.Ordinal));
            if (attr != null)
                return attr;

            if (loop++ > 100)
                return null;
        }
        ;

        return null;
    }

    static readonly string[] EditorAttributeNames =
    [
        "Serenity.EditorAttribute",
        "@serenity-is/corelib:EditorAttribute",
        "Serenity.ElementAttribute",
        "@serenity-is/corelib:ElementAttribute",
        "Serenity.Decorators.registerEditor",
        "@serenity-is/corelib:Decorators.registerEditor",
        "Decorators.registerEditor",
        "registerEditor",
        "Serenity.Decorators.element",
        "@serenity-is/corelib:Decorators.element",
        "Decorators.element"
    ];

    public static readonly string[] EditorBaseClasses =
    [
        "Serenity.Extensions.GridEditorBase",
        "GridEditorBase",
        "@serenity-is/extensions:GridEditorBase",
        "Serenity.LookupEditorBase",
        "LookupEditorBase",
        "@serenity-is/corelib:LookupEditorBase",
        "LookupEditor",
        "@serenity-is/corelib:LookupEditor",
        "ServiceLookupEditor",
        "@serenity-is/corelib:ServiceLookupEditor",
        "ServiceLookupEditorBase",
        "@serenity-is/corelib:ServiceLookupEditorBase",
    ];

    public static readonly string[] FormatterBaseClasses =
    [
        "FormatterBase",
        "@serenity-is/corelib:FormatterBase"
    ];

    protected bool IsEditorType(ExternalType type)
    {
        if (type.IsAbstract == true ||
            type.IsInterface == true ||
            type.IsEnum == true)
            return false;

        if (type.GenericParameters?.Any(x => string.IsNullOrEmpty(x.Default)) == true)
            return false;

        if (type.Fields != null &&
            type.Fields.Any(x => x.IsStatic == true &&
                x.Name == "[Symbol.typeInfo]" &&
                x.Type == "EditorTypeInfo"))
            return true;

        if (HasBaseType(type, EditorBaseClasses))
            return true;

        if (GetAttribute(type, inherited: true, attributeNames: EditorAttributeNames) != null)
            return true;

        return false;
    }

    static readonly string[] FormatterAttributeNames =
    [
        "Serenity.Decorators.registerFormatter",
        "@serenity-is/corelib:Decorators.registerFormatter",
        "Decorators.registerFormatter",
        "registerFormatter"
    ];

    protected bool IsFormatterType(ExternalType type)
    {
        if (type.IsAbstract == true ||
            type.IsEnum == true ||
            type.IsInterface == true)
            return false;

        if (type.GenericParameters?.Any(x => string.IsNullOrEmpty(x.Default)) == true)
            return false;

        if (type.Fields != null &&
            type.Fields.Any(x => x.IsStatic == true &&
                x.Name == "[Symbol.typeInfo]" &&
                x.Type == "FormatterTypeInfo"))
            return true;

        if (HasBaseType(type, FormatterBaseClasses))
            return true;

        if (GetAttribute(type, inherited: true, attributeNames: FormatterAttributeNames) != null)
            return true;

        return type.Interfaces != null && type.Interfaces.Any(x =>
            x == "Serenity.ISlickFormatter" ||
            x == "Slick.Formatter" ||
            x == "@serenity-is/corelib:Formatter" ||
            x == "@serenity-is/corelib/slick:Formatter" ||
            x?.EndsWith("ISlickFormatter", StringComparison.Ordinal) == true);
    }

    /// <summary>
    /// Tells whether a type is a record view, a client side component that shows something about a record, e.g. a hover
    /// card, which registers with <c>this.registerRecordView(...)</c>, so that its type info is a <c>RecordViewTypeInfo</c>.
    /// </summary>
    protected static bool IsRecordViewType(ExternalType type)
    {
        if (type.IsAbstract == true ||
            type.IsEnum == true ||
            type.IsInterface == true)
            return false;

        if (type.GenericParameters?.Any(x => string.IsNullOrEmpty(x.Default)) == true)
            return false;

        return type.Fields != null &&
            type.Fields.Any(x => x.IsStatic == true &&
                x.Name == "[Symbol.typeInfo]" &&
                x.Type == "RecordViewTypeInfo");
    }

    protected abstract void GenerateAll();

    public List<GeneratedSource> Run()
    {
        Reset();
        GenerateAll();
        return generatedCode;
    }
}