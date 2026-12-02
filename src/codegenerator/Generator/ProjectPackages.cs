using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace Serenity.CodeGenerator;

/// <summary>
/// The files that the packages of a restored project have for the current platform, from its project.assets.json file,
/// which doesn't need a build.
/// </summary>
public class ProjectPackages
{
    private readonly Dictionary<string, string> assemblies = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> natives = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Reads the packages.
    /// </summary>
    /// <param name="assetsFile">The path of the project.assets.json file.</param>
    /// <param name="targetFramework">The target framework, used when the project has several.</param>
    /// <param name="runtimeIdentifiers">The runtime identifiers of the platform from the most specific one, or null for the
    /// ones of the current platform.</param>
    public static ProjectPackages Load(string assetsFile, string? targetFramework = null,
        IReadOnlyList<string>? runtimeIdentifiers = null)
    {
        var result = new ProjectPackages();
        runtimeIdentifiers ??= GetRuntimeIdentifiers();

        using var document = JsonDocument.Parse(File.ReadAllText(assetsFile));
        var root = document.RootElement;

        // others are for a runtime identifier of the project, e.g. net10.0/linux-x64
        var targets = root.GetProperty("targets").EnumerateObject()
            .Where(x => !x.Name.Contains('/', StringComparison.Ordinal)).ToArray();
        if (targets.Length == 0)
            return result;

        var target = targets.FirstOrDefault(x => string.Equals(x.Name, targetFramework, StringComparison.OrdinalIgnoreCase));
        if (target.Value.ValueKind != JsonValueKind.Object)
            target = targets[0];

        var folders = root.GetProperty("packageFolders").EnumerateObject().Select(x => x.Name).ToArray();
        var libraries = root.GetProperty("libraries");

        foreach (var library in target.Value.EnumerateObject())
        {
            if (!libraries.TryGetProperty(library.Name, out var info) ||
                !info.TryGetProperty("path", out var path) ||
                info.GetProperty("type").GetString() != "package")
                continue;

            string? find(string file) => folders.Select(x => Path.GetFullPath(Path.Combine(x, path.GetString()!, file)))
                .FirstOrDefault(File.Exists);

            void add(Dictionary<string, string> files, string key, string file)
            {
                if (!files.ContainsKey(key) && find(file) is { } found)
                    files[key] = found;
            }

            // the files for the platform come before the ones for any
            if (library.Value.TryGetProperty("runtimeTargets", out var runtimeTargets))
            {
                foreach (var runtimeIdentifier in runtimeIdentifiers)
                {
                    foreach (var item in runtimeTargets.EnumerateObject())
                    {
                        if (item.Value.GetProperty("rid").GetString() != runtimeIdentifier)
                            continue;

                        if (item.Value.GetProperty("assetType").GetString() == "native")
                            add(result.natives, Path.GetFileName(item.Name), item.Name);
                        else if (item.Name.EndsWith(".dll", StringComparison.OrdinalIgnoreCase))
                            add(result.assemblies, Path.GetFileNameWithoutExtension(item.Name), item.Name);
                    }
                }
            }

            if (library.Value.TryGetProperty("runtime", out var runtime))
            {
                foreach (var item in runtime.EnumerateObject())
                    if (item.Name.EndsWith(".dll", StringComparison.OrdinalIgnoreCase))
                        add(result.assemblies, Path.GetFileNameWithoutExtension(item.Name), item.Name);
            }
        }

        return result;
    }

    /// <summary>
    /// Gets the runtime identifiers that the files of a package may be for, from the most specific one.
    /// </summary>
    private static List<string> GetRuntimeIdentifiers()
    {
        var arch = RuntimeInformation.ProcessArchitecture.ToString().ToLowerInvariant();

        // the identifier of the runtime may be for a distribution, e.g. ubuntu.24.04-x64, which packages don't have files for
        string[] systems = OperatingSystem.IsWindows() ? ["win"] :
            OperatingSystem.IsMacOS() ? ["osx", "unix"] :
            !OperatingSystem.IsLinux() ? ["unix"] :
            RuntimeInformation.RuntimeIdentifier.Contains("musl", StringComparison.Ordinal) ||
            RuntimeInformation.RuntimeIdentifier.StartsWith("alpine", StringComparison.Ordinal) ?
                ["linux-musl", "linux", "unix"] : ["linux", "unix"];

        return [.. systems.SelectMany(x => new[] { x + "-" + arch, x }), "any"];
    }

    /// <summary>
    /// Gets the path of an assembly.
    /// </summary>
    /// <param name="name">The name of the assembly.</param>
    /// <returns>The path, or null when no package has it.</returns>
    public string? FindAssembly(string name)
    {
        return assemblies.GetValueOrDefault(name);
    }

    /// <summary>
    /// Gets the path of a native library.
    /// </summary>
    /// <param name="name">The name that the assembly uses, which may have no extension and no lib prefix.</param>
    /// <returns>The path, or null when no package has it.</returns>
    public string? FindNative(string name)
    {
        string[] extensions = ["", ".dll", ".so", ".dylib"];
        return extensions.SelectMany(x => new[] { name + x, "lib" + name + x })
            .Select(x => natives.GetValueOrDefault(x)).FirstOrDefault(x => x is not null);
    }
}
