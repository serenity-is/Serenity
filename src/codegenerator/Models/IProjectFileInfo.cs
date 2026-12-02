namespace Serenity.CodeGenerator
{
    public interface IProjectFileInfo
    {
        string ProjectFile { get; }
        IFileSystem FileSystem { get; }

        string[]? GetAssemblyList(string[]? configured, bool quiet = false);
        string? GetAssemblyName();
        string? GetDotNetSergen();
        string? GetEsmAssetBasePath();
        IDictionary<string, string?> GetGlobalUsings();
        string? GetNullable();
        string? GetOutDir();
        string? GetProjectAssetsFile();
        string? GetRootNamespace();
        Version? GetSerenityWebVersion();
        string? GetTargetFramework();
        bool Restore();
        bool UsesSourceGenerators();
    }
}