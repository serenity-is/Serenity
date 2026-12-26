
namespace Serenity.CodeGeneration;

public partial class ServerTypingsGenerator
{
    protected virtual void EnqueueInitialTypes()
    {
        var visitedForAnnotations = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

#if ISSOURCEGENERATOR
        if (Compilation.AssemblyName is { Length: > 0 } assemblyName)
            assemblyNames.Add(assemblyName);

        var types = Compilation.GetSymbolsWithName(s => true, SymbolFilter.Type).OfType<TypeReference>().ToArray();

        var collector = new ExportedTypesCollector(cancellationToken);
        collector.VisitNamespace(Compilation.GlobalNamespace);
        foreach (var expType in collector.GetPublicTypes())
            ScanAnnotationTypeAttributes(expType);

        EnqueueInitialTypesFrom(types);
#else
        foreach (var assembly in Assemblies)
        {
            foreach (var module in assembly.Modules)
            {
                TypeDefinition[] asmModuleTypes;
                try
                {
                    var typeFilter = TypeFilter ?? (type => true);
                    asmModuleTypes = [.. module.Types.Where(typeFilter)];
                }
                catch
                {
                    // skip assemblies that doesn't like to list its types (e.g. some SignalR reported in #2340)
                    continue;
                }

                if (module.HasAssemblyReferences)
                {
                    foreach (var refAsm in module.AssemblyReferences)
                    {
                        if (!visitedForAnnotations.Contains(refAsm.Name))
                        {
                            visitedForAnnotations.Add(refAsm.Name);

                            if (SkipPackages.ForAnnotations(refAsm.Name))
                                continue;

                            if (Assemblies.Any(x => string.Equals(x.Name.Name,
                                refAsm.Name, StringComparison.OrdinalIgnoreCase)))
                                continue;

                            try
                            {

                                var refDef = module.AssemblyResolver.Resolve(refAsm);
                                if (refDef != null)
                                {
                                    foreach (var refMod in refDef.Modules)
                                    {
                                        foreach (var refType in refMod.GetTypes())
                                        {
                                            ScanAnnotationTypeAttributes(refType);
                                        }
                                    }
                                }
                            }
                            catch
                            {
                            }
                        }
                    }
                }

                EnqueueInitialTypesFrom(asmModuleTypes);
            }
        }
#endif
    }

    protected virtual bool ShouldExcludeInitialType(TypeDefinition type)
    {
        if (type.IsAbstract &&
             TypingsUtils.GetAttr(type, "Serenity.ComponentModel", "ScriptIncludeAttribute") == null)
            return true;

#if ISSOURCEGENERATOR
        if (type.ContainingType != null && type.DeclaredAccessibility !=  
            Microsoft.CodeAnalysis.Accessibility.Public)
            return true;
#endif

        if (TypingsUtils.GetAttr(type, "Serenity.ComponentModel", "TransformIgnoreAttribute") != null)
            return true;

        return false;
    }

    private const string MvcNamespace = "Microsoft.AspNetCore.Mvc";
    private const string ControllerBase = "ControllerBase";
    private const string ServicesNS = "Serenity.Services";
    private const string ServiceEndpoint = "ServiceEndpoint";

    private bool IsServiceEndpoint(TypeReference[] baseTypes, TypeDefinition type)
    {
        return TypingsUtils.Contains(baseTypes, ServicesNS, ServiceEndpoint) ||
            (TypingsUtils.Contains(baseTypes, MvcNamespace, ControllerBase) && // controllers in .Endpoints namespace
             type.NamespaceOf()?.EndsWith(".Endpoints", StringComparison.Ordinal) == true);
    }

    private CustomAttribute? GetColumnsScriptAttribute(TypeDefinition type)
    {
        return TypingsUtils.GetAttr(type, "Serenity.ComponentModel", "ColumnsScriptAttribute", emptyTypes);
    }

    private CustomAttribute? GetFormScriptAttribute(TypeDefinition type)
    {
        return TypingsUtils.GetAttr(type, "Serenity.ComponentModel", "FormScriptAttribute", emptyTypes);
    }

    private CustomAttribute? GetNestedPermissionKeysAttribute(TypeDefinition type)
    {
        return TypingsUtils.GetAttr(type, "Serenity.ComponentModel", "NestedPermissionKeysAttribute", emptyTypes);
    }

    protected static bool IsRowType(TypeReference[] baseTypes)
    {
        return TypingsUtils.Contains(baseTypes, "Serenity.Data", "Row") ||
            TypingsUtils.Contains(baseTypes, "Serenity.Data", "Row`1");
    }

    protected static bool IsServiceRequest(TypeReference[] baseTypes)
    {
        return TypingsUtils.Contains(baseTypes, ServicesNS, "ServiceRequest");
    }
    
    protected static bool IsServiceResponse(TypeReference[] baseTypes)
    {
        return TypingsUtils.Contains(baseTypes, ServicesNS, "ServiceResponse");
    }   

    protected virtual bool ShouldIncludeInitialType(TypeDefinition type)
    {
        var baseTypes = type.EnumerateBaseClasses().ToArray();

        return IsServiceRequest(baseTypes) ||
            IsServiceResponse(baseTypes) ||
            IsRowType(baseTypes) ||
            IsServiceEndpoint(baseTypes, type) ||
            GetColumnsScriptAttribute(type) != null ||
            GetFormScriptAttribute(type) != null ||
            GetNestedPermissionKeysAttribute(type) != null ||
            GetEditorTemplateAttribute(type, out _) != null ||
            TypingsUtils.GetAttr(type, "Serenity.ComponentModel", "ScriptIncludeAttribute", emptyTypes) != null ||
            GetLazyLoadIncludeFor(type) != null;
    }

    /// <summary>
    /// Keeps the name of the file for a type whose code has another name than the type, e.g. CustomerService for a
    /// CustomerEndpoint, so that a type with that name gets another one.
    /// </summary>
    private void ReserveFileName(TypeDefinition type)
    {
        var baseTypes = type.EnumerateBaseClasses().ToArray();
        var identifier = IsServiceEndpoint(baseTypes, type) ? GetControllerIdentifier(type) :
            GetFormScriptAttribute(type) != null ? GetFormIdentifier(type, IsServiceRequest(baseTypes)) :
            GetEditorTemplateAttribute(type, out _) != null ? GetEditorDefaultsIdentifier(type) : null;

        if (identifier != null && identifier != type.Name)
            scriptFileNames.Add(GetTypingFileNameFor(ScriptNamespaceFor(type), identifier));
    }

    private static string GetFormIdentifier(TypeDefinition type, bool isServiceRequest)
    {
        var name = type.Name;
        return isServiceRequest && name.EndsWith(requestSuffix, StringComparison.Ordinal) ?
            name[..^requestSuffix.Length] + "Form" : name;
    }

    protected virtual void EnqueueInitialTypesFrom(TypeDefinition[] types)
    {
        foreach (var fromType in types)
        {
#if ISSOURCEGENERATOR
            TrackUnresolvedAttributes(fromType.GetAttributes());
#endif
            PreVisitType(fromType);
            ScanAnnotationTypeAttributes(fromType);

            if (ShouldExcludeInitialType(fromType))
                continue;

            if (ShouldIncludeInitialType(fromType))
            {
                ReserveFileName(fromType);
                EnqueueType(fromType);
                continue;
            }

            if (TypingsUtils.GetAttr(fromType, "Serenity.ComponentModel", "LookupScriptAttribute", emptyTypes) != null)
                lookupScripts.Add(fromType);
        }
    }

    protected virtual bool EnqueueType(TypeDefinition type)
    {
#if ISSOURCEGENERATOR
        // the code is for Paged<T>, not for Paged<int>
        type = type.OriginalDefinition;
#endif

        if (!visited.Add(GetTypeKey(type)))
            return false;

        generateQueue.Enqueue(type);
        return true;
    }

    private void EnqueueMemberType(TypeReference memberType)
    {
        if (memberType == null)
            return;

        var enumType = TypingsUtils.GetEnumTypeFrom(memberType);
        if (enumType != null)
        {
            EnqueueType(enumType);
            return;
        }

        EnqueueStringEnumType(memberType);

        if (memberType is GenericInstanceType genericType &&
            genericType.GenericArguments() is { } genericArguments)
        {
            foreach (var argument in genericArguments)
                EnqueueStringEnumType(argument);
        }
    }

    /// <summary>
    /// Enqueues the type when it is a <see cref="StringEnum"/> type, so its TypeScript is generated even when it is
    /// only used as the argument of a field type like <c>StringEnumField&lt;T&gt;</c>.
    /// </summary>
    private void EnqueueStringEnumType(TypeReference? type)
    {
        if (!IsStringEnumType(type) || type?.Resolve() is not { } resolved)
            return;

        EnqueueType(resolved);
    }

    /// <summary>
    /// Enqueues the string enumerations named by the arguments of the <see cref="EnumEditorAttribute"/> attributes
    /// of a member, e.g. <c>[EnumEditor(typeof(WidgetCategory))]</c> on a string property.
    /// </summary>
    private void EnqueueStringEnumAttributes(IEnumerable<CustomAttribute>? attributes)
    {
        if (attributes == null)
            return;

        foreach (var attribute in attributes)
        {
            var attributeType = attribute.AttributeType();
            if (attributeType == null ||
                attributeType.NamespaceOf() != "Serenity.ComponentModel" ||
                attributeType.Name != "EnumEditorAttribute")
                continue;

            foreach (var argument in attribute.ConstructorArguments() ?? [])
            {
                if (argument.Type?.FullNameOf() == "System.Type" &&
                    argument.Value is TypeReference typeReference)
                    EnqueueStringEnumType(typeReference);
            }
        }
    }

    protected virtual void EnqueueTypeMembers(TypeDefinition type)
    {
        foreach (var field in type.FieldsOf())
        {
#if ISSOURCEGENERATOR
            TrackUnresolvedAttributes(field.GetAttributes());
#endif
            if (!field.IsStatic && field.IsPublic())
            {
                EnqueueMemberType(field.FieldType());
                EnqueueStringEnumAttributes(field.GetAttributes());
            }
        }

        foreach (var property in type.PropertiesOf())
        {
#if ISSOURCEGENERATOR
            TrackUnresolvedAttributes(property.GetAttributes());
#endif
            if (!TypingsUtils.IsPublicInstanceProperty(property))
                continue;

            EnqueueMemberType(property.PropertyType());
            EnqueueStringEnumAttributes(property.GetAttributes());
        }
    }

}