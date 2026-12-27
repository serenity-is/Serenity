namespace Serenity.Testing.Playwright;

public record EntityInfo(Type Type)
{
    protected EntityInfo(EntityInfo other)
    {
        Type = other.Type;
        displayName = other.displayName;
        identifier = other.identifier;
        itemName = other.itemName;
        fullName = other.fullName;
        gridTitle = other.gridTitle;
        moduleKey = other.moduleKey;
        @namespace = other.@namespace;
        pageUrl = other.pageUrl;
        windowTitle = other.windowTitle;
    }

    private string displayName;
    private string identifier;
    private string itemName;
    private string fullName;
    private string gridTitle;
    private string moduleKey;
    private string @namespace;
    private string pageUrl;
    private string windowTitle;

    public string Identifier
    {
        get => identifier ?? (Type.Name.EndsWith("Grid", StringComparison.Ordinal) ?
            Type.Name[0..^4] : (Type.Name.EndsWith("Dialog", StringComparison.Ordinal) ?
                Type.Name[0..^6] : Type.Name));
        set => identifier = value;
    }

    public string ModuleKey
    {
        get => moduleKey ?? Type.Namespace switch
        {
            "StartSharp.Tests.BasicSamples" => "BasicSamples",
            "StartSharp.Tests.Northwind" => "Northwind",
            "StartSharp.Tests.AdvancedSamples" => "AdvancedSamples",
            _ => GetModuleKey(Type.Namespace)
        };
        set => moduleKey = value;
    }

    // what follows the Tests part of a namespace, e.g. Sales in MyApp.Tests.Sales and Sales.Orders in MyApp.Tests.Sales.Orders,
    // or the last part of a namespace without it
    private static string GetModuleKey(string typeNamespace)
    {
        var parts = typeNamespace?.Split('.') ?? [];
        var tests = Array.IndexOf(parts, "Tests");
        var module = tests >= 0 ? string.Join('.', parts[(tests + 1)..]) : parts.LastOrDefault();
        return string.IsNullOrEmpty(module) ? "__UnknownModuleName__" : module;
    }

    public string ItemName
    {
        get => itemName ?? Identifier;
        set => itemName = value;
    }

    public string DisplayName
    {
        get => displayName ?? ItemName.SimplePluralize();
        set => displayName = value;
    }

    public string FullName
    {
        get => fullName ?? Namespace + "." + Type.Name;
        set => fullName = value;
    }

    public string GridTitle
    {
        get => gridTitle ?? DisplayName;
        set => gridTitle = value;
    }

    public string WindowTitle
    {
        get => windowTitle ?? DisplayName;
        set => windowTitle = value;
    }

    public string Namespace
    {
        get => @namespace ?? Type.Namespace switch
        {
            "StartSharp.Tests.BasicSamples" => "Serenity.Demo.BasicSamples",
            "StartSharp.Tests.Northwind" => "Serenity.Demo.Northwind",
            "StartSharp.Tests.AdvancedSamples" => "Serenity.Demo.AdvancedSamples",
            _ => ModuleKey
        };
        set => @namespace = value;
    }

    public string PageUrl
    {
        get => pageUrl ?? ModuleKey.Replace('.', '/') + "/" + Identifier + PageUrlSuffix;
        set => pageUrl = value;
    }

    public string PageUrlSuffix { get; set; } = "";
}