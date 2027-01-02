#if ISSOURCEGENERATOR
using System.Collections.Concurrent;
#else
using Serenity.CodeGeneration;
#endif
using Serenity.TypeScript;
using System.Threading;

namespace Serenity.CodeGenerator;

public class TSTypeListerAST
{
    private readonly List<string> fileNames = [];
    private readonly HashSet<string> exportedTypeNames = [];
    private readonly IFileSystem fileSystem;
    private readonly ConcurrentDictionary<string, object>? astCache;
    private readonly TSModuleResolver moduleResolver;
    private readonly CancellationToken cancellationToken;
    private readonly SourceFileContext? context;

    internal TSTypeListerAST(IFileSystem fileSystem, string tsConfigDir,
        TSConfig tsConfig, ConcurrentDictionary<string, object>? astCache = null,
        CancellationToken cancellationToken = default)
    {
        this.fileSystem = fileSystem ?? throw new ArgumentNullException(nameof(fileSystem));
        this.astCache = astCache;
        if (tsConfigDir is null || tsConfigDir is "")
            throw new ArgumentNullException(nameof(tsConfigDir));

        moduleResolver = new TSModuleResolver(fileSystem, tsConfigDir, tsConfig);
        this.cancellationToken = cancellationToken;
    }

    private TSTypeListerAST(TSTypeListerAST other, SourceFile sourceFile)
    {
        fileNames = other.fileNames;
        exportedTypeNames = other.exportedTypeNames;
        fileSystem = other.fileSystem;
        astCache = other.astCache;
        moduleResolver = other.moduleResolver;
        cancellationToken = other.cancellationToken;
        processFileQueue = other.processFileQueue;
        processByFullPath = other.processByFullPath;
        resolvedExternals = other.resolvedExternals;
        parsedFiles = other.parsedFiles;
        sourceFileInfos = other.sourceFileInfos;
        reExportedTypes = other.reExportedTypes;
        context = new SourceFileContext(sourceFile);
    }

    private sealed class SourceFileContext(SourceFile sourceFile)
    {
        public SourceFile SourceFile { get; } = sourceFile;
        public string? SourceText { get; } = sourceFile.Text;
        public bool IsDeclarationFile { get; } = sourceFile.IsDeclarationFile;

        // Parent stack for the current module nesting. Entries are never truncated;
        // Level is moved up/down instead, so traversal does not allocate per node.
        private readonly struct ModuleLevel(ModuleDeclaration module, string ns, bool ambient)
        {
            public ModuleDeclaration Module { get; } = module;
            public string Namespace { get; } = ns;
            public bool Ambient { get; } = ambient;
        }

        private readonly List<ModuleLevel> levels = [];
        public int Level { get; private set; }

        public ModuleDeclaration GetModuleAt(int level) => levels[level].Module;
        public string GetNamespaceAt(int level) => level < 0 ? "" : levels[level].Namespace;
        public string CurrentNamespace => Level == 0 ? "" : levels[Level - 1].Namespace;
        public bool CurrentAmbient => IsDeclarationFile || (Level != 0 && levels[Level - 1].Ambient);
        public string ParentNamespace => Level <= 1 ? "" : levels[Level - 2].Namespace;
        public bool ParentAmbient => IsDeclarationFile || (Level > 1 && levels[Level - 2].Ambient);

        public void PushModule(ModuleDeclaration module)
        {
            var parentNamespace = Level == 0 ? "" : levels[Level - 1].Namespace;
            var name = module.Name?.GetText(SourceText) ?? "";
            var ns = string.IsNullOrEmpty(parentNamespace) ? name : parentNamespace + "." + name;
            var isAmbient = IsDeclarationFile ||
                (Level != 0 && levels[Level - 1].Ambient) ||
                (module.Flags & NodeFlags.Ambient) != 0 ||
                module.HasModifier(SyntaxKind.DeclareKeyword);

            var level = new ModuleLevel(module, ns, isAmbient);
            if (Level == levels.Count)
                levels.Add(level);
            else
                levels[Level] = level;
            Level++;
        }

        public void PopModule()
        {
            Level--;
        }
    }

    public void AddInputFile(string path)
    {
        fileNames.Add(path);
    }

    static bool HasExportModifier(INode? node)
    {
        return node != null && node.HasModifier(SyntaxKind.ExportKeyword);
    }

    static bool HasDeclareModifier(INode? node)
    {
        return node != null && node.HasModifier(SyntaxKind.DeclareKeyword);
    }

    IEnumerable<INode> EnumerateTypesAndModules(IEnumerable<INode> nodes)
    {
        foreach (var node in nodes)
        {
            if (node is ModuleDeclaration module)
            {
                foreach (var x in EnumerateModule(module))
                    yield return x;
            }
            else if (node.Kind == SyntaxKind.ClassDeclaration ||
                node.Kind == SyntaxKind.InterfaceDeclaration ||
                node.Kind == SyntaxKind.TypeAliasDeclaration ||
                node.Kind == SyntaxKind.EnumDeclaration)
            {
                yield return node;
            }
        }
    }

    IEnumerable<INode> EnumerateModule(ModuleDeclaration module)
    {
        context!.PushModule(module);
        try
        {
            yield return module;
            if (module.Body is ModuleDeclaration nestedModule)
            {
                foreach (var x in EnumerateModule(nestedModule))
                    yield return x;
            }
            else if (module.Body is IBlockLike blockLike &&
                blockLike.Statements != null)
            {
                foreach (var x in EnumerateTypesAndModules(blockLike.Statements))
                    yield return x;
            }
        }
        finally
        {
            context.PopModule();
        }
    }

    string GetNamespace(INode? node)
    {
        return context?.CurrentNamespace ?? "";
    }

    string GetParentNamespace()
    {
        return context?.ParentNamespace ?? "";
    }

    bool IsParentUnderAmbientNamespace()
    {
        return context?.ParentAmbient ?? false;
    }

    string? PrependNamespace(string? s, INode? node)
    {
        return PrependNamespaceAt(s, context?.Level - 1 ?? -1);
    }

    string? PrependNamespaceAt(string? s, int level)
    {
        var ns = context?.GetNamespaceAt(level) ?? "";
        if (!string.IsNullOrEmpty(ns))
            return ns + "." + s;
        return s;
    }

    string? AddTypeArgs(string? text, NodeArray<ITypeNode>? args)
    {
        if (args != null &&
            args.Count > 0)
        {
            if (args.Count == 1)
                return text + "<" + GetText(args[0]) + ">";

            var sb = new System.Text.StringBuilder();
            sb.Append(text);
            sb.Append('<');
            for (var i = 0; i < args.Count; i++)
            {
                if (i > 0)
                    sb.Append(',');
                sb.Append(GetText(args[i]));
            }
            sb.Append('>');
            return sb.ToString();
        }

        return text;
    }

    string? GetText(INode? node)
    {
        if (node is PropertyAccessExpression pac)
        {
            return GetText(pac.Expression) + "." + GetText(pac.Name);
        }
        else if (node is QualifiedName qfn)
        {
            return GetText(qfn.Left) + "." + GetText(qfn.Right);
        }
        else if (node is ExpressionWithTypeArguments ewta)
        {
            if (ewta.Expression is Identifier ewti && ewti.Text != null)
                return AddTypeArgs(ewti.Text, ewta.TypeArguments);
            if (ewta.Expression is PropertyAccessExpression ewpa)
                return AddTypeArgs(GetText(ewpa), ewta.TypeArguments);
        }
        else if (node is Identifier idt && idt.Text is not null)
            return idt.Text;
        else if (node is ITypeNode)
        {
            if (node.Kind == SyntaxKind.StringKeyword)
                return "string";
            else if (node.Kind == SyntaxKind.AnyKeyword)
                return "any";
            else if (node.Kind == SyntaxKind.BooleanKeyword)
                return "boolean";
            else if (node.Kind == SyntaxKind.NumberKeyword)
                return "number";
            if (node is TypeReferenceNode tr)
            {
                if (tr.TypeName is Identifier tri && tri.Text != null)
                    return AddTypeArgs(tri.Text, tr.TypeArguments);

                if (tr.TypeName is QualifiedName trq)
                    return AddTypeArgs(GetText(trq), tr.TypeArguments);
            }

            if (node is ArrayTypeNode atn)
                return GetText(atn.ElementType) + "[]";
        }
        else if (node is IHasNameProperty de && de.Name != null)
            return GetText(de.Name);
        else if (node is TypeLiteralNode tln)
        {
            var text = tln.GetText(context?.SourceText);
            return string.IsNullOrEmpty(text) ? "{}" : text;
        }
        return node?.GetText(context?.SourceText);
    }

    static bool GetBasicLiteralValue(IExpression? node, out object? value)
    {
        // these don't change the value, e.g. ("x" as const)
        while (true)
        {
            var inner = node switch
            {
                ParenthesizedExpression parenthesized => parenthesized.Expression,
                AsExpression asExpression => asExpression.Expression,
                SatisfiesExpression satisfies => satisfies.Expression,
                TypeAssertion assertion => assertion.Expression,
                _ => null
            };

            if (inner is null)
                break;

            node = inner;
        }

        if (node is StringLiteral sl)
        {
            value = sl.Text;
            return true;
        }

        if (node is NoSubstitutionTemplateLiteral template)
        {
            value = template.Text;
            return true;
        }

        if (node is NumericLiteral nl)
        {
            value = double.TryParse(nl.Text, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) ?
                number : double.PositiveInfinity;
            return true;
        }

        if (node is BooleanLiteral bl)
        {
            value = bl.Kind == SyntaxKind.TrueKeyword;
            return true;
        }

        if (node is NullLiteral)
        {
            value = null;
            return true;
        }

        value = null;
        return false;
    }

    object? GetLiteralValue(IExpression? node, bool isTypeInfo = false)
    {
        if (node == null)
            return null;

        if (GetBasicLiteralValue(node, out var value))
            return value;

        string? identifierName = null;
        if (node is Identifier identifier)
            identifierName = identifier.Text;

        if (string.IsNullOrEmpty(identifierName))
            return null;

        // special case for Serenity, no need to parse corelib
        if (isTypeInfo && identifierName == "nsSerenity")
            return "Serenity.";

        var ctx = context;
        if (ctx != null)
        {
            for (var i = ctx.Level - 1; i >= 0; i--)
            {
                var module = ctx.GetModuleAt(i);
                if (module.Body is ModuleBlock mb &&
                    TryGetLiteralValueInScope(module, mb.Statements, identifierName!, isTypeInfo, out var moduleValue))
                    return moduleValue;
            }

            if (ctx.SourceFile.Statements != null &&
                TryGetLiteralValueInScope(ctx.SourceFile, ctx.SourceFile.Statements, identifierName!, isTypeInfo, out var sourceValue))
                return sourceValue;
        }

        return null;
    }

    bool TryGetLiteralValueInScope(INode parent, IEnumerable<INode> children,
        string identifierName, bool isTypeInfo, out object? value)
    {
        foreach (var child in children)
        {
            if (child is VariableStatement vs &&
                vs.DeclarationList?.Declarations is { } declarations)
            {
                foreach (var dec in declarations)
                {
                    if (GetText(dec.Name) == identifierName)
                    {
                        if (GetBasicLiteralValue(dec.Initializer, out var v))
                        {
                            value = v;
                            return true;
                        }

                        if (isTypeInfo &&
                            dec.Type is LiteralTypeNode declt &&
                            declt.Literal is StringLiteral decltsl)
                        {
                            value = decltsl.Text;
                            return true;
                        }

                        value = null;
                        return true;
                    }
                }
            }
        }

        if (parent is SourceFile sourceFile &&
            sourceFile.ExternalModuleIndicator is not null)
        {
            foreach (var child in children)
            {
                if (child is not ImportDeclaration import)
                    continue;
                if (import.ModuleSpecifier is not StringLiteral id)
                    continue;

                var elements = (import.ImportClause?.NamedBindings as NamedImports)?.Elements;
                if (elements is null)
                    continue;

                foreach (var element in elements)
                {
                    if (element.Name is Identifier nameIdentifier &&
                        nameIdentifier.Text == identifierName)
                    {
                        var resolveResult = ResolveModule(id.Text, sourceFile.FileName, false);
                        if (resolveResult?.FullPath is null)
                        {
                            value = null;
                            return true;
                        }

                        var subFile = ParseFile(resolveResult.ActualPath ?? resolveResult.FullPath, null, extractExportsOnly: true);
                        if (subFile is null || subFile.Statements is null || subFile.ExternalModuleIndicator is null)
                        {
                            value = null;
                            return true;
                        }

                        var statements = subFile.Statements;

                        foreach (var subStatement in statements)
                        {
                            if (subStatement is VariableStatement vs &&
                                vs.HasModifier(SyntaxKind.ExportKeyword) &&
                                vs.DeclarationList?.Declarations is { } declarations)
                            {
                                foreach (var dec in declarations)
                                {
                                    if (GetText(dec.Name) == identifierName)
                                    {
                                        if (GetBasicLiteralValue(dec.Initializer, out var v))
                                        {
                                            value = v;
                                            return true;
                                        }

                                        if (isTypeInfo &&
                                            dec.Type is LiteralTypeNode declt &&
                                            declt.Literal is StringLiteral decltsl)
                                        {
                                            value = decltsl.Text;
                                            return true;
                                        }

                                        value = null;
                                        return true;
                                    }
                                }
                            }
                        }

                        value = null;
                        return true;
                    }
                }
            }
        }

        value = null;
        return false;
    }


    string? GetTypeReferenceExpression(INode? node, bool isDecorator = false)
    {
        return GetTypeReferenceExpression(node, out _, isDecorator);
    }

    string? GetTypeReferenceExpression(INode? node, out string? genericArgs,
        bool isDecorator = false)
    {
        genericArgs = null;

        if (node == null)
            return string.Empty;

        if (node is IntersectionTypeNode intersectionType)
        {
            if (intersectionType.Types != null &&
                intersectionType.Types.Count > 0)
            {
                var sb = new System.Text.StringBuilder();
                sb.Append('[');
                var first = true;
                foreach (var type in intersectionType.Types)
                {
                    var name = GetTypeReferenceExpression(type, isDecorator: false);
                    if (name == null)
                        continue;
                    if (!first)
                        sb.Append(',');
                    first = false;
                    sb.Append(name.ToDoubleQuoted());
                }
                sb.Append(']');
                return sb.ToString();
            }

            return null;
        }

        if (node is TypeLiteralNode typeLiteral)
        {
            if (typeLiteral.Members is not null &&
                typeLiteral.Members.Count > 0)
            {
                var members = GetInterfaceOrLiteralTypeMembers(typeLiteral.Members);
                var sb = new System.Text.StringBuilder();
                sb.Append('{');
                for (var i = 0; i < members.Count; i++)
                {
                    if (i > 0)
                        sb.Append(',');
                    sb.Append(members[i].Name.ToDoubleQuoted());
                    sb.Append(':');
                    sb.Append(members[i].Type.ToDoubleQuoted());
                }
                sb.Append('}');
                return sb.ToString();
            }

            return null;
        }

        var text = GetText(node);
        if (text is null || text.Length == 0 || text == "any")
            return null;

        if (text[0] == '(' ||
            text[0] == '{' ||
            text.Contains('|'))
            return null;

        if (text == "number" || text == "string" || text == "boolean")
            return text;

        var noGeneric = text;
        var lt = noGeneric.IndexOf('<');
        if (lt >= 0 && noGeneric[^1] == '>')
        {
            genericArgs = text[(lt + 1)..^1];
            noGeneric = noGeneric[..lt];
        }

        string functionSuffix = string.Empty;
        if (isDecorator)
        {
            var ldi = noGeneric.LastIndexOf('.');
            if (ldi > 0)
            {
                functionSuffix = noGeneric[ldi..].ToString();
                noGeneric = noGeneric[..ldi];
            }
        }

        var dotIndex = noGeneric.IndexOf('.');
        var beforeDot = dotIndex >= 0 ? noGeneric[..dotIndex] : null;
        var afterDot = dotIndex >= 0 ? noGeneric[dotIndex..] : null;

        var ctx = context;
        if (ctx != null)
        {
            for (var i = ctx.Level - 1; i >= 0; i--)
            {
                var module = ctx.GetModuleAt(i);
                if (module.Body is ModuleBlock mb &&
                    ResolveTypeReferenceInScope(module, mb.Statements, noGeneric, dotIndex,
                        beforeDot, afterDot, functionSuffix, i) is { } moduleResult)
                    return moduleResult;
            }

            if (ctx.SourceFile.Statements != null &&
                ResolveTypeReferenceInScope(ctx.SourceFile, ctx.SourceFile.Statements, noGeneric, dotIndex,
                    beforeDot, afterDot, functionSuffix, -1) is { } sourceResult)
                return sourceResult;
        }
        var ns = GetNamespace(node);
        while (!string.IsNullOrEmpty(ns))
        {
            var s = ns + "." + noGeneric.ToString();
            if (exportedTypeNames.Contains(s))
                return s + functionSuffix;

            var idx = ns.LastIndexOf('.');
            if (idx >= 0)
                ns = ns[..idx];
            else
                break;
        }

        return noGeneric.ToString() + functionSuffix;
    }

    string? ResolveTypeReferenceInScope(INode parent, IEnumerable<INode> children,
        string noGeneric, int dotIndex, string? beforeDot, string? afterDot,
        string functionSuffix, int namespaceLevel)
    {
        if (parent is SourceFile sourceFile &&
            sourceFile.ExternalModuleIndicator is not null)
        {
            foreach (var child in children)
            {
                if (child is not ImportDeclaration import)
                    continue;
                if (import.ModuleSpecifier is not StringLiteral id)
                    continue;

                if (import.ImportClause?.Name is Identifier name &&
                    name.Text == noGeneric)
                    return id.Text + ":" + name.Text + functionSuffix;

                var elements = (import.ImportClause?.NamedBindings as NamedImports)?.Elements;
                if (elements is null)
                    continue;

                foreach (var element in elements)
                {
                    if (element.Name is Identifier nameIdentifier &&
                        nameIdentifier.Text == noGeneric)
                    {
                        var module = id.Text!;
                        var resolved = ResolveModule(id.Text, sourceFile.FileName, false)?.ModuleName;
                        // other than relative paths, only the ones mapped to a file of the project, e.g. "@/Some/File",
                        // are replaced, as the types of packages are known by the names they are imported with
                        if (resolved is not null &&
                            (module.StartsWith('.') ||
                             (resolved.StartsWith('/') && !resolved.StartsWith("/../", StringComparison.Ordinal))))
                            module = resolved;

                        // import { LookupEditorBase as Base }
                        return module + ":" + (element.PropertyName?.Text ?? nameIdentifier.Text) + functionSuffix;
                    }
                }
            }
        }

        if (dotIndex < 0)
        {
            foreach (var child in children)
            {
                if ((child.Kind == SyntaxKind.ClassDeclaration &&
                     GetText((child as ClassDeclaration)!.Name) == noGeneric) ||
                    (child.Kind == SyntaxKind.InterfaceDeclaration &&
                     GetText((child as InterfaceDeclaration)!.Name) == noGeneric) ||
                    (child.Kind == SyntaxKind.EnumDeclaration &&
                     GetText((child as EnumDeclaration)!.Name) == noGeneric))
                    return PrependNamespaceAt(noGeneric, namespaceLevel) + functionSuffix;
            }
        }
        else
        {
            foreach (var child in children)
            {
                if (child.Kind == SyntaxKind.ImportEqualsDeclaration)
                {
                    if (GetText((child as ImportEqualsDeclaration)!.Name) == beforeDot)
                    {
                        var fullName = GetText((child as ImportEqualsDeclaration)!.ModuleReference) +
                            afterDot!.ToString();
                        if (exportedTypeNames.Contains(fullName))
                            return fullName + functionSuffix;
                    }
                }
            }
        }

        return null;
    }

    string? GetBaseType(ClassDeclaration node)
    {
        if (node.HeritageClauses == null)
            return null;

        foreach (var heritage in node.HeritageClauses)
        {
            if (heritage.Token == SyntaxKind.ExtendsKeyword &&
                heritage.Types != null)
            {
                foreach (var type in heritage.Types)
                    return GetTypeReferenceExpression(type);
            }
        }

        return null;
    }

    List<string>? GetInterfaces(ClassDeclaration node)
    {
        var result = new List<string>();
        if (node.HeritageClauses == null)
            return result;

        foreach (var heritage in node.HeritageClauses)
        {
            if (heritage.Token == SyntaxKind.ImplementsKeyword &&
                heritage.Types != null)
            {
                foreach (var type in heritage.Types)
                    result.Add(GetTypeReferenceExpression(type)!);
            }
        }

        return result.Count != 0 ? result : null;
    }

    List<string>? GetBaseInterfaces(InterfaceDeclaration node)
    {
        if (node.HeritageClauses == null)
            return null;

        var result = new List<string>();
        foreach (var heritage in node.HeritageClauses)
        {
            if (heritage.Token == SyntaxKind.ExtendsKeyword &&
                heritage.Types != null)
            {
                foreach (var type in heritage.Types)
                    result.Add(GetTypeReferenceExpression(type)!);
            }
        }

        return result.Count == 0 ? null : result;
    }

    string? GetTransformIncludeTypeName(InterfaceDeclaration node)
    {
        if (node.HeritageClauses == null)
            return null;

        foreach (var heritage in node.HeritageClauses)
        {
            if (heritage.Token != SyntaxKind.ExtendsKeyword ||
                heritage.Types == null)
                continue;

            foreach (var type in heritage.Types)
            {
                var name = GetTypeReferenceExpression(type);
                if (name != "TransformInclude" &&
                    name?.EndsWith(":TransformInclude", StringComparison.Ordinal) != true)
                    continue;

                if (type.TypeArguments is { Count: 1 })
                    return GetInterfaceGenericArgumentValue(type.TypeArguments[0]);
            }
        }

        return null;
    }

    string? GetLazyLoadGroup(ClassDeclaration node)
    {
        if (node.HeritageClauses == null)
            return null;

        foreach (var heritage in node.HeritageClauses)
        {
            if (heritage.Token != SyntaxKind.ImplementsKeyword ||
                heritage.Types == null)
                continue;

            foreach (var type in heritage.Types)
            {
                var name = GetTypeReferenceExpression(type);
                if (name != "LazyLoadInclude" &&
                    name?.EndsWith(":LazyLoadInclude", StringComparison.Ordinal) != true)
                    continue;

                if (type.TypeArguments is { Count: 1 })
                    return GetInterfaceGenericArgumentValue(type.TypeArguments[0]);
            }
        }

        return null;
    }

    string? GetInterfaceGenericArgumentValue(ITypeNode arg)
    {
        if (arg is TypeQueryNode typeQuery &&
            typeQuery.ExprName is IExpression expr)
            return GetLiteralValue(expr, isTypeInfo: true) as string;

        if (arg is LiteralTypeNode literalType)
            return GetLiteralValue(literalType.Literal, isTypeInfo: true) as string;

        return GetText(arg);
    }

    List<ExternalGenericParameter>? TypeParametersToExternal(NodeArray<TypeParameterDeclaration>? p)
    {
        if (p == null || p.Count == 0)
            return null;

        var result = new List<ExternalGenericParameter>(p.Count);
        foreach (var k in p)
        {
            result.Add(new ExternalGenericParameter
            {
                Name = GetText(k.Name),
                Default = GetTypeReferenceExpression(k.Default) ?? GetText(k.Default),
                Extends = k.Constraint is TypeReferenceNode trn ? (GetTypeReferenceExpression(trn.TypeName) ?? GetText(trn.TypeName)) : null
            });
        }
        return result;
    }

    bool IsUnderAmbientNamespace(INode? node)
    {
        return context?.CurrentAmbient ?? false;
    }

    ExternalAttribute? DecoratorToExternalAttribute(Decorator decorator)
    {
        if (decorator.Expression == null)
            return null;

        var result = new ExternalAttribute();

        PropertyAccessExpression? pae;
        if (decorator.Expression.Kind == SyntaxKind.CallExpression)
        {
            var ce = decorator.Expression as CallExpression;
            if (ce!.Expression != null &&
                ce.Expression.Kind == SyntaxKind.PropertyAccessExpression)
            {
                pae = ce.Expression as PropertyAccessExpression;
                result.Type = GetTypeReferenceExpression(pae, isDecorator: true);
            }

            if (ce.Arguments != null &&
                ce.Arguments.Count > 0)
                result.Arguments ??= [];

            foreach (var arg in ce.Arguments!)
            {
                result.Arguments!.Add(new()
                {
                    Value = GetLiteralValue(arg)
                });
            }
        }
        else if (decorator.Expression.Kind == SyntaxKind.PropertyAccessExpression)
        {
            pae = decorator.Expression as PropertyAccessExpression;
            result.Type = GetTypeReferenceExpression(pae);
        }

        return result;
    }

    List<ExternalAttribute>? DecoratorsToExternalAttributes(List<Decorator>? decorators)
    {
        if (decorators == null)
            return null;

        var result = new List<ExternalAttribute>(decorators.Count);
        foreach (var decorator in decorators)
            result.Add(DecoratorToExternalAttribute(decorator)!);
        return result;
    }

    List<ExternalMember> GetClassMembers(ClassDeclaration node)
    {
        var result = new List<ExternalMember>();
        var used = new HashSet<string>();

        if (node.Members == null)
            return result;

        foreach (var member in node.Members)
        {

            if (member.Kind != SyntaxKind.MethodDeclaration &&
                member.Kind != SyntaxKind.PropertyDeclaration &&
                member.Kind != SyntaxKind.Constructor)
                continue;

            var name = member.Name != null ? GetText(member.Name) : "$ctor";

            if (!used.Add(name!))
                continue;

            ExternalMember externalMember;

            if (member.Kind == SyntaxKind.PropertyDeclaration)
            {
                externalMember = new ExternalMember();

                var pd = (member as PropertyDeclaration)!;
                if (pd.Type != null)
                {
                    if (name == "[Symbol.typeInfo]" &&
                        member.HasModifier(SyntaxKind.StaticKeyword) &&
                        pd.Type is TypeReferenceNode trn &&
                        trn.TypeName is Identifier trni &&
                        trn.TypeArguments?.Count == 1 &&
                        trn.TypeArguments[0] is LiteralTypeNode trnl &&
                        trnl.Literal is StringLiteral trnll)
                    {
                        externalMember.Type = trni.Text;
                        externalMember.Value = trnll.Text;
                    }
                    else if (name == "[Symbol.typeInfo]" &&
                        member.HasModifier(SyntaxKind.StaticKeyword) &&
                        pd.Type is ImportTypeNode itn &&
                        itn.Argument is LiteralTypeNode itnl &&
                        itnl.Literal is StringLiteral itnls &&
                        itn.Qualifier is Identifier itnq &&
                        itn.TypeArguments?.Count == 1 &&
                        itn.TypeArguments[0] is LiteralTypeNode itnlt &&
                        itnlt.Literal is StringLiteral itnlts)
                    {
                        externalMember.Type = itnq.Text;
                        externalMember.Value = itnlts.Text;
                    }
                    else
                        externalMember.Type = GetTypeReferenceExpression(pd.Type);
                }
                else if (
                    name == "[Symbol.typeInfo]" &&
                    member.HasModifier(SyntaxKind.StaticKeyword) &&
                    pd.Initializer is CallExpression ce &&
                    ce.Expression is PropertyAccessExpression pae &&
                    ce.Arguments?.Count >= 1 &&
                    pae.Name?.Text is string paet &&
                    paet.StartsWith("register", StringComparison.Ordinal) &&
                    GetLiteralValue(ce.Arguments[0], isTypeInfo: true) is string ltns)
                {
                    externalMember.Type = paet[8..] + "TypeInfo";
                    externalMember.Value = ltns;
                }
                else if (
                    name == "[Symbol.typeInfo]" &&
                    member.HasModifier(SyntaxKind.StaticKeyword) &&
                    pd.Initializer is CallExpression ce2 &&
                    ce2.Expression is Identifier ce2e &&
                    ce2.Arguments?.Count >= 1 &&
                    ce2e.Text is string ce2et &&
                    ce2et.EndsWith("TypeInfo", StringComparison.Ordinal) == true &&
                    GetLiteralValue(ce2.Arguments[0], isTypeInfo: true) is string ce2ets)
                {
                    externalMember.Type = char.ToUpperInvariant(ce2et[0]) + ce2et[1..];
                    externalMember.Value = ce2ets;
                }

                if (pd.Initializer is StringLiteral sl)
                    externalMember.Value = sl.Text;
                else if (pd.Initializer?.Kind == SyntaxKind.FalseKeyword)
                    externalMember.Value = false;
                else if (pd.Initializer?.Kind == SyntaxKind.TrueKeyword)
                    externalMember.Value = true;
            }
            else if (member.Kind == SyntaxKind.MethodDeclaration)
            {
                externalMember = new ExternalMethod
                {
                    Arguments = []
                };
                var md = (member as MethodDeclaration)!;
                if (md.Type != null)
                    externalMember.Type = GetTypeReferenceExpression(md.Type);

                foreach (var arg in md.Parameters!)
                    (externalMember as ExternalMethod)!.Arguments!.Add(MapMethodParam(arg));
            }
            else if (member.Kind == SyntaxKind.Constructor)
            {
                externalMember = new ExternalMethod
                {
                    Arguments = [],
                    IsConstructor = true
                };
                var md = (member as ConstructorDeclaration)!;

                foreach (var arg in md.Parameters!)
                    (externalMember as ExternalMethod)!.Arguments!.Add(MapMethodParam(arg));
            }
            else
                continue;

            externalMember.Name = name;
            if (member.HasModifier(SyntaxKind.StaticKeyword))
                externalMember.IsStatic = true;
            var decorators = member.GetDecorators();
            externalMember.Attributes = DecoratorsToExternalAttributes(decorators);

            result.Add(externalMember);
        }

        return result;
    }

    List<ExternalMember>? GetInterfaceMembers(InterfaceDeclaration node)
    {
        if (node.Members == null)
            return null;

        return GetInterfaceOrLiteralTypeMembers(node.Members);
    }

    List<ExternalMember> GetInterfaceOrLiteralTypeMembers(NodeArray<ITypeElement>? members)
    {
        var result = new List<ExternalMember>();
        var used = new HashSet<string>();

        if (members is null)
            return result;

        foreach (var member in members)
        {
            if (member.Kind != SyntaxKind.PropertySignature &&
                member.Kind != SyntaxKind.MethodSignature)
                continue;

            var name = (member.Name as ILiteralLikeNode)?.Text ??
                (member.Name as Identifier)?.Text;

            if (string.IsNullOrEmpty(name))
                continue;

            if (!used.Add(name!))
                continue;

            ExternalMember externalMember;

            if (member.Kind == SyntaxKind.PropertySignature)
            {
                externalMember = new();
                var pd = (member as PropertySignature)!;
                if (pd.Type != null)
                    externalMember.Type = GetTypeReferenceExpression(pd.Type);
            }
            else if (member.Kind == SyntaxKind.MethodSignature)
            {
                externalMember = new ExternalMethod
                {
                    Arguments = []
                };
                var md = (member as MethodSignature)!;
                if (md.Type != null)
                    externalMember.Type = GetTypeReferenceExpression(md.Type);

                foreach (var arg in md.Parameters!)
                    (externalMember as ExternalMethod)!.Arguments!.Add(MapMethodParam(arg));
            }
            else
                continue;

            externalMember.Name = name;
            var decorators = member.GetDecorators();
            externalMember.Attributes = DecoratorsToExternalAttributes(decorators);

            result.Add(externalMember);
        }
        return result;
    }

    ExternalType EnumToExternalType(EnumDeclaration enumDec)
    {
        var result = new ExternalType
        {
            Namespace = GetNamespace(enumDec),
            Name = GetText(enumDec.Name),
            IsDeclaration = IsUnderAmbientNamespace(enumDec) ? true : null,
            IsEnum = true
        };

        return result;
    }

    static void SplitMembers(List<ExternalMember>? members, ExternalType target)
    {
        target.Fields = null;
        target.Methods = null;
        if (members == null)
            return;

        foreach (var member in members)
        {
            if (member is ExternalMethod method)
                (target.Methods ??= []).Add(method);
            else
                (target.Fields ??= []).Add(member);
        }
    }

    ExternalType ClassToExternalType(ClassDeclaration klass)
    {
        var result = new ExternalType
        {
            BaseType = GetBaseType(klass),
            GenericParameters = TypeParametersToExternal(klass.TypeParameters),
            IsAbstract = klass.HasModifier(SyntaxKind.AbstractKeyword) ? true : null,
            Namespace = GetNamespace(klass),
            Name = GetText(klass.Name),
            IsDeclaration = IsUnderAmbientNamespace(klass) ? true : null
        };

        var members = GetClassMembers(klass);
        SplitMembers(members, result);
        result.Interfaces = GetInterfaces(klass);
        result.LazyLoadGroup = GetLazyLoadGroup(klass);
        var decorators = klass.GetDecorators();
        result.Attributes = DecoratorsToExternalAttributes(decorators);

        return result;
    }

    ExternalType InterfaceToExternalType(InterfaceDeclaration intf)
    {
        var result = new ExternalType
        {
            GenericParameters = TypeParametersToExternal(intf.TypeParameters),
            Namespace = GetNamespace(intf),
            Name = GetText(intf.Name),
            IsInterface = true,
            IsDeclaration = IsUnderAmbientNamespace(intf) ? true : null
        };

        var members = GetInterfaceMembers(intf);
        SplitMembers(members, result);
        result.Interfaces = GetBaseInterfaces(intf);
        result.TransformIncludeTypeName = GetTransformIncludeTypeName(intf);
        var decorators = intf.GetDecorators();
        result.Attributes = DecoratorsToExternalAttributes(decorators);

        return result;
    }

    ExternalType? TypeAliasToExternalType(TypeAliasDeclaration typeAlias)
    {
        var result = new ExternalType
        {
            GenericParameters = TypeParametersToExternal(typeAlias.TypeParameters),
            Namespace = GetNamespace(typeAlias),
            Name = GetText(typeAlias.Name),
            IsInterface = true,
            IsDeclaration = IsUnderAmbientNamespace(typeAlias) ? true : null
        };

        if (typeAlias.Type is IntersectionTypeNode intersectionType)
        {
            if (intersectionType.Types!.Count == 0)
                return null;

            result.IsIntersectionType = true;
            var interfaces = new List<string>(intersectionType.Types.Count);
            foreach (var type in intersectionType.Types)
            {
                var name = GetTypeReferenceExpression(type);
                if (name != null)
                    interfaces.Add(name);
            }
            result.Interfaces = interfaces;
        }
        else if (typeAlias.Type is TypeLiteralNode typeLiteral)
        {
            var members = GetInterfaceOrLiteralTypeMembers(typeLiteral.Members);
            SplitMembers(members, result);
        }
        else
            return null;

        return result;
    }

    private ExternalArgument MapMethodParam(ParameterDeclaration arg)
    {
        var type = GetTypeReferenceExpression(arg.Type, out string? genericArguments);
        return new()
        {
            Name = GetText(arg.Name),
            Type = type,
            GenericArguments = genericArguments
        };
    }

    List<ExternalMember> GetModuleMembers(ModuleDeclaration node)
    {
        var result = new List<ExternalMember>();
        var used = new HashSet<string>();

        var statements = (node.Body as Block)?.Statements;
        if (statements is null)
            return result;

        foreach (var member in statements)
        {
            if (member.Kind != SyntaxKind.MethodDeclaration &&
                member.Kind != SyntaxKind.PropertyDeclaration)
                continue;

            var name = GetText((member as MethodDeclaration)?.Name ?? (member as PropertyDeclaration)?.Name);
            if (name == null || !used.Add(name))
                continue;

            ExternalMember externalMember;

            if (member.Kind == SyntaxKind.PropertyDeclaration)
            {
                externalMember = new();
                var pd = (member as PropertyDeclaration)!;
                if (pd.Type != null)
                    externalMember.Type = GetTypeReferenceExpression(pd.Type);
            }
            else if (member.Kind == SyntaxKind.MethodDeclaration)
            {
                externalMember = new ExternalMethod
                {
                    Arguments = []
                };
                var md = (member as MethodDeclaration)!;
                if (md.Type != null)
                    externalMember.Type = GetTypeReferenceExpression(md.Type);

                foreach (var arg in md.Parameters!)
                {
                    (externalMember as ExternalMethod)!.Arguments!.Add(MapMethodParam(arg));
                }
            }
            else
                continue;

            externalMember.Name = name;
            externalMember.IsStatic = true;
            var decorators = member.GetDecorators();
            externalMember.Attributes = DecoratorsToExternalAttributes(decorators);

            result.Add(externalMember);
        }

        return result;
    }

    ExternalType ModuleToExternalType(ModuleDeclaration module)
    {
        var result = new ExternalType
        {
            Namespace = GetParentNamespace(),
            Name = GetText(module.Name),
            IsInterface = true,
            IsDeclaration = IsParentUnderAmbientNamespace() ? true : null
        };

        var members = GetModuleMembers(module);
        SplitMembers(members, result);

        return result;
    }

    List<ExternalType> ExtractTypes(SourceFile sourceFile, HashSet<string> visited)
    {
        var worker = new TSTypeListerAST(this, sourceFile);
        return worker.ExtractTypesCore(sourceFile, visited);
    }

    List<ExternalType> ExtractTypesCore(SourceFile sourceFile, HashSet<string> visited)
    {
        var result = new List<ExternalType>();

        if (sourceFile.Statements == null)
            return result;

        if (!sourceFileInfos.TryGetValue(sourceFile, out var sourceFileInfo))
            sourceFileInfo = null;

        if (sourceFile.ExternalModuleIndicator is not null)
        {
            foreach (var statement in sourceFile.Statements)
            {
                if (statement is not ExportDeclaration exportDeclaration)
                    continue;

                string? identifier;
                if (exportDeclaration.ModuleSpecifier is not Identifier ms)
                {
                    if (exportDeclaration.ModuleSpecifier is not StringLiteral sl)
                        continue;
                    identifier = sl.Text;
                }
                else
                    identifier = ms.Text;

                if (string.IsNullOrEmpty(identifier))
                    continue;

                var resolveResult = ResolveModule(identifier, sourceFile.FileName, false);
                if (resolveResult?.FullPath is null ||
                    visited.Contains(resolveResult.FullPath))
                    continue;

                visited.Add(resolveResult.FullPath);
                var subFile = ParseFile(resolveResult.ActualPath ?? resolveResult.FullPath, sourceFileInfo?.ModuleName, true);
                if (subFile is null)
                    continue;

                var subTypes = ExtractTypes(subFile, visited);

                void addSubType(ExternalType type)
                {
                    type.Module = sourceFileInfo!.ModuleName;
                    type.Namespace = null;

                    if (sourceFileInfo?.ModuleName != null &&
                        !sourceFileInfo.ModuleName.StartsWith('/') &&
                        !sourceFileInfo.ModuleName.StartsWith('.'))
                    {
                        if (type.BaseType != null &&
                            type.BaseType.Contains(':') &&
                            type.BaseType.StartsWith('.'))
                            type.BaseType = sourceFileInfo.ModuleName + ":" + type.BaseType.Split(':').Last();

                        if (type.Attributes != null)
                        {
                            foreach (var attr in type.Attributes)
                            {
                                if (attr.Type != null &&
                                    attr.Type.Contains(':', StringComparison.Ordinal) &&
                                    attr.Type.StartsWith('.'))
                                    attr.Type = sourceFileInfo.ModuleName + ":" + attr.Type.Split(':').Last();
                            }
                        }
                    }

                    reExportedTypes[type] = true;
                    result.Add(type);
                }

                if (exportDeclaration.ExportClause is not NamedExports namedExports)
                {
                    foreach (var type in subTypes)
                    {
                        if (string.IsNullOrEmpty(type.Namespace))
                            addSubType(type);
                    }
                }
                else if (namedExports.Elements is not null)
                {
                    foreach (var element in namedExports.Elements)
                    {
                        if (element.Name is not Identifier nameIdentifier)
                            continue;

                        var name = element.PropertyName?.Text ?? nameIdentifier.Text;
                        foreach (var type in subTypes)
                        {
                            if (string.IsNullOrEmpty(type.Namespace) && type.Name == name)
                                addSubType(type);
                        }
                    }
                }
            }
        }

        var exportedNames = GetExportListNames(sourceFile!);

        bool isExported(INode node, INode? name)
        {
            return sourceFile.IsDeclarationFile || HasExportModifier(node) ||
                exportedNames?.Contains(GetText(name) ?? "") == true;
        }

        foreach (var node in EnumerateTypesAndModules(sourceFile!.Statements))
        {
            switch (node.Kind)
            {
                case SyntaxKind.ClassDeclaration:
                    var klass = node as ClassDeclaration;

                    // export default class { } has no name that others can use
                    if (klass!.Name is not null && isExported(node, klass.Name))
                    {
                        var exportedType = ClassToExternalType(klass!);
                        result.Add(exportedType);
                    }
                    break;

                case SyntaxKind.EnumDeclaration:
                    var enumDec = node as EnumDeclaration;
                    if (isExported(node, enumDec!.Name))
                    {
                        var exportedType = EnumToExternalType(enumDec!);
                        result.Add(exportedType);
                    }
                    break;


                case SyntaxKind.InterfaceDeclaration:
                    var intf = node as InterfaceDeclaration;

                    if (isExported(node, intf!.Name))
                    {
                        var exportedType = InterfaceToExternalType(intf!);
                        result.Add(exportedType);
                    }
                    break;

                case SyntaxKind.TypeAliasDeclaration:
                    if (node is not TypeAliasDeclaration typeAlias ||
                        typeAlias.Type is null ||
                        typeAlias.TypeParameters?.Count > 0 || // can't handle yet
                        !isExported(node, typeAlias.Name))
                        break;

                    {
                        var exportedType = TypeAliasToExternalType(typeAlias);
                        if (exportedType != null)
                            result.Add(exportedType);
                    }

                    break;

                case SyntaxKind.ModuleDeclaration:
                    var modul = node as ModuleDeclaration;

                    if (sourceFile.IsDeclarationFile || HasExportModifier(modul) ||
                        (!IsParentUnderAmbientNamespace() && !HasDeclareModifier(modul)))
                    {
                        var exportedType = ModuleToExternalType(modul!);
                        result.Add(exportedType);
                    }
                    break;
            }
        }

        AddLazyEnumRegistrations(sourceFile.Statements, result);

        return result;
    }

    /// <summary>
    /// Gets the names in the lists like <c>export { MyEditor };</c> of a file, or null when there are none. One that is
    /// exported with another name is left out, as others can't import it with its own name.
    /// </summary>
    static HashSet<string>? GetExportListNames(SourceFile sourceFile)
    {
        HashSet<string>? names = null;

        foreach (var statement in sourceFile.Statements ?? [])
        {
            // a type export has no value that an import could use
            if (statement is not ExportDeclaration { IsTypeOnly: false, ModuleSpecifier: null,
                ExportClause: NamedExports { Elements: { } elements } })
                continue;

            foreach (var element in elements)
            {
                if (!element.IsTypeOnly && element.Name is Identifier { Text: { } name } &&
                    (element.PropertyName is null || element.PropertyName.Text == name))
                    (names ??= new(StringComparer.Ordinal)).Add(name);
            }
        }

        return names;
    }

    /// <summary>
    /// Reads the <c>registerEnum</c> calls of a file whose options have <c>lazyLoadInclude</c>, e.g. the ones the server typings
    /// generator writes for an enum with that option of its <c>[EnumKey]</c>, and gives their enums a <c>registerEnum</c>
    /// attribute with the full name, the enum key and that option, and the group, so the lazy type loader includes them like
    /// a class implementing <c>LazyLoadInclude</c>. Other calls are left alone, so the other enums are listed as before.
    /// </summary>
    void AddLazyEnumRegistrations(NodeArray<IStatement>? statements, List<ExternalType> types)
    {
        if (statements == null)
            return;

        foreach (var statement in statements)
        {
            if (statement is not ExpressionStatement { Expression: CallExpression call } ||
                call.Arguments is not { Count: >= 3 } args ||
                args[0] is not Identifier enumName)
                continue;

            var callee = call.Expression switch
            {
                Identifier identifier => identifier.Text,
                PropertyAccessExpression access => GetText(access.Name),
                _ => null
            };

            if (callee != "registerEnum")
                continue;

            var type = types.FirstOrDefault(x => x.IsEnum == true && string.IsNullOrEmpty(x.Namespace) && x.Name == enumName.Text);
            if (type == null || args[2] is not ObjectLiteralExpression options)
                continue;

            string? enumKey = null;
            object? lazyLoadInclude = null;
            foreach (var property in options.Properties ?? [])
            {
                if (property is not PropertyAssignment assignment)
                    continue;

                var name = assignment.Name is StringLiteral literalName ? literalName.Text : GetText(assignment.Name);
                if (name == "enumKey")
                    enumKey = GetLiteralValue(assignment.Initializer) as string;
                else if (name == "lazyLoadInclude")
                {
                    // true and false are keyword tokens here, not boolean literals
                    lazyLoadInclude = assignment.Initializer?.Kind switch
                    {
                        SyntaxKind.TrueKeyword => true,
                        SyntaxKind.FalseKeyword => false,
                        _ => GetLiteralValue(assignment.Initializer)
                    };
                }
            }

            if (lazyLoadInclude is not (true or string { Length: > 0 }))
                continue;

            var fullName = GetLiteralValue(args[1]) as string;
            type.LazyLoadGroup = lazyLoadInclude as string;
            (type.Attributes ??= []).Add(new ExternalAttribute
            {
                Type = "registerEnum",
                Arguments =
                [
                    new() { Value = fullName },
                    new() { Name = "enumKey", Value = enumKey ?? fullName },
                    new() { Name = "lazyLoadInclude", Value = lazyLoadInclude }
                ]
            });
        }
    }

    private void ExtractExportedTypeNames(SourceFile sourceFile, HashSet<string> target)
    {
        var worker = new TSTypeListerAST(this, sourceFile);
        worker.ExtractExportedTypeNamesCore(sourceFile, target);
    }

    private void ExtractExportedTypeNamesCore(SourceFile sourceFile, HashSet<string> target)
    {
        if (sourceFile!.Statements == null ||
            sourceFile?.ExternalModuleIndicator is not null)
            return;

        foreach (var node in EnumerateTypesAndModules(sourceFile!.Statements))
        {
            switch (node.Kind)
            {
                case SyntaxKind.ClassDeclaration:
                    if (sourceFile.IsDeclarationFile || HasExportModifier(node))
                    {
                        var klass = node as ClassDeclaration;
                        target.Add(PrependNamespace(GetText(klass!.Name), klass)!);
                    }
                    break;

                case SyntaxKind.EnumDeclaration:
                    if (sourceFile.IsDeclarationFile || HasExportModifier(node))
                    {
                        var enumDec = node as EnumDeclaration;
                        target.Add(PrependNamespace(GetText(enumDec!.Name), enumDec)!);
                    }
                    break;

                case SyntaxKind.InterfaceDeclaration:
                    if (sourceFile.IsDeclarationFile || HasExportModifier(node))
                    {
                        var intf = node as InterfaceDeclaration;
                        target.Add(PrependNamespace(GetText(intf!.Name), intf)!);
                    }
                    break;

                case SyntaxKind.ModuleDeclaration:
                    if (sourceFile.IsDeclarationFile || HasExportModifier(node))
                    {
                        var modul = node as ModuleDeclaration;
                        if (sourceFile.IsDeclarationFile || HasExportModifier(modul) ||
                            (!IsParentUnderAmbientNamespace() && !HasDeclareModifier(modul)))
                            target.Add(PrependNamespaceAt(GetText(modul!.Name), (context?.Level ?? 1) - 2)!);
                    }
                    break;
            }
        }
    }

    readonly ConcurrentQueue<ResolveResult> processFileQueue = new();
    readonly ConcurrentDictionary<string, Lazy<string>> processByFullPath = new();
    readonly ConcurrentDictionary<string, ResolveResult> resolvedExternals = new();
    readonly ConcurrentDictionary<string, SourceFile> parsedFiles = new();

    private class SourceFileInfo
    {
        public string? ModuleName { get; set; }
    }

    private readonly ConcurrentDictionary<SourceFile, SourceFileInfo> sourceFileInfos = new();

    /// <summary>
    /// The types a file lists because it re-exports them from another file, e.g. with <c>export { X } from "./x"</c>,
    /// which <see cref="ExtractTypes()"/> puts after the ones the files declare themselves, so that a lookup that
    /// takes the first match, e.g. by registration key, prefers the declaring file. ExternalType has reference
    /// equality.
    /// </summary>
    private readonly ConcurrentDictionary<ExternalType, bool> reExportedTypes = new();

    SourceFile ParseFile(string fileFullPath, string? moduleName, bool extractExportsOnly)
    {
        cancellationToken.ThrowIfCancellationRequested();

        return parsedFiles.GetOrAdd(fileFullPath, (fileFullPath) =>
        {
            SourceFile sourceFile;
            try
            {
                var sourceFileText = fileSystem.ReadAllText(fileFullPath);

                // the last version of each file is kept, as the imports of a file depend on its folder
                if (astCache is not null &&
                    astCache.TryGetValue(fileFullPath, out var cached) &&
                    cached is SourceFile cachedFile &&
                    cachedFile.Text == sourceFileText)
                    sourceFile = cachedFile;
                else
                {
                    sourceFile = new Parser().ParseSourceFile(fileFullPath, sourceFileText);
                    if (astCache is not null)
                        astCache[fileFullPath] = sourceFile;
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // if a file can't be read or parsed it is better to go on with an empty one, log to console for sergen
                Console.Error.WriteLine("Error parsing file: {0}, {1}", fileFullPath, ex.Message);
                sourceFile = new SourceFile();
            }

            if (sourceFile.ExternalModuleIndicator is not null)
            {
                var sourceFileInfo = sourceFileInfos.GetOrAdd(sourceFile, static (s) => new SourceFileInfo());
                sourceFileInfo.ModuleName = moduleName;

                foreach (var node in sourceFile.Statements!)
                {
                    if (node.Kind == SyntaxKind.ImportEqualsDeclaration &&
                        node is ImportEqualsDeclaration ied &&
                        ied.ModuleReference?.Kind == SyntaxKind.ExternalModuleReference)
                    {
                    }
                    else if (node.Kind == SyntaxKind.ImportDeclaration &&
                        node is ImportDeclaration id &&
                        id.ModuleSpecifier is StringLiteral sl)
                    {
                        ResolveModule(sl.Text, fileFullPath, enqueue: !extractExportsOnly);
                    }
                }
            }

            return sourceFile;
        });
    }

    ResolveResult? ResolveModule(string? fileNameOrModule, string? referencedFrom, bool enqueue)
    {
        bool nonRelative = fileNameOrModule is not null &&
            fileNameOrModule.Length > 0 &&
            fileNameOrModule[0] != '.';

        if (nonRelative &&
            resolvedExternals.TryGetValue(fileNameOrModule!, out ResolveResult? resolveResult))
        {
        }
        else
        {
            resolveResult = moduleResolver.Resolve(fileNameOrModule, referencedFrom);

            if (resolveResult is not null && nonRelative)
                resolvedExternals.TryAdd(fileNameOrModule!, resolveResult);
        }

        if (resolveResult is null)
            return null;

        if (enqueue)
        {
            return new ResolveResult
            {
                ModuleName = processByFullPath.GetOrAdd(resolveResult!.FullPath!, x => new Lazy<string>(() =>
                {
                    processFileQueue.Enqueue(resolveResult);
                    return resolveResult!.ModuleName!;
                })).Value,
                FullPath = resolveResult.FullPath
            };
        }
        else
            return resolveResult;
    }

    /// <summary>
    /// Whether the file is an index file of its folder, e.g. <c>index.ts</c>, <c>index.tsx</c> or <c>index.d.ts</c>.
    /// </summary>
    private static bool IsIndexFile(string? fileName)
    {
        if (string.IsNullOrEmpty(fileName))
            return false;

        var name = System.IO.Path.GetFileName(fileName);
        var dot = name.IndexOf('.');
        return dot > 0 && string.Equals(name.Substring(0, dot), "index", StringComparison.OrdinalIgnoreCase);
    }

    public List<ExternalType> ExtractTypes()
    {
        fileNames.AsParallel()
            .Select(x => ResolveModule(x, referencedFrom: null, enqueue: true))
            .ToArray();

        SourceFile[] sourceFiles = [];
        while (!processFileQueue.IsEmpty)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var currentQueue = processFileQueue.ToArray();
            while (!processFileQueue.IsEmpty)
                processFileQueue.TryDequeue(out _);
            sourceFiles =
            [
                .. sourceFiles,
                .. currentQueue.AsParallel()
                    .Select(x => ParseFile((x.ActualPath ?? x.FullPath)!, x.ModuleName, extractExportsOnly: false)),
            ];
        }

        // the files are parsed in parallel, so they are ordered by path for a result that does not depend on timing,
        // the index files last, as they usually re-export the types of the others
        sourceFiles = [.. sourceFiles
            .OrderBy(x => IsIndexFile(x.FileName))
            .ThenBy(x => x.FileName, StringComparer.Ordinal)];

        exportedTypeNames.Clear();
        foreach (var hashset in sourceFiles.AsParallel().Select(sourceFile =>
        {
            cancellationToken.ThrowIfCancellationRequested();
            var hashset = new HashSet<string>();
            ExtractExportedTypeNames(sourceFile, hashset);
            return hashset;
        }).ToArray())
        {
            foreach (var x in hashset)
                exportedTypeNames.Add(x);
        }

        var result = new List<ExternalType>();
        var resultIndex = new Dictionary<string, int>();

        var reExported = new List<ExternalType>();

        foreach (var types in sourceFiles.AsParallel().AsOrdered().Select(sourceFile =>
        {
            cancellationToken.ThrowIfCancellationRequested();
            var result = ExtractTypes(sourceFile, []);
            foreach (var r in result)
            {
                r.SourceFile = sourceFile.FileName;
                r.Module = sourceFileInfos.TryGetValue(sourceFile, out var sfi) ? sfi.ModuleName : null;
            }
            return result;
        }).ToArray())
        {
            foreach (var k in types)
            {
                if (reExportedTypes.ContainsKey(k))
                {
                    reExported.Add(k);
                    continue;
                }

                if (resultIndex.TryGetValue(k.FullName, out int index))
                    continue;
                resultIndex[k.FullName] = result.Count;
                result.Add(k);
            }
        }

        // a type that a file re-exports from another one comes after the types that the files declare, e.g. after
        // the same class listed for its own file, so the first match of a lookup is the file that declares it
        foreach (var k in reExported)
        {
            if (resultIndex.TryGetValue(k.FullName, out int index))
                continue;
            resultIndex[k.FullName] = result.Count;
            result.Add(k);
        }

        return result;
    }
}