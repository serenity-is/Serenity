using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.Loader;

namespace Serenity.CodeGenerator;

/// <summary>
/// Loads the assemblies of a project, and the native libraries they use, apart from the ones of this process.
/// </summary>
/// <param name="resolveAssembly">Gets the path of an assembly, or null when the project doesn't have it.</param>
/// <param name="resolveNative">Gets the path of a native library, or null when the project doesn't have it.</param>
public class ProjectLoadContext(Func<AssemblyName, string?> resolveAssembly, Func<string, string?> resolveNative)
    : AssemblyLoadContext("ProjectLoadContext")
{
    /// <summary>
    /// Creates a context for the build output of a project, which finds the files through its deps.json file.
    /// </summary>
    /// <param name="assemblyFile">The full path of the output assembly of the project.</param>
    public static ProjectLoadContext ForOutput(string assemblyFile)
    {
        var resolver = new AssemblyDependencyResolver(assemblyFile);
        return new(resolver.ResolveAssemblyToPath, resolver.ResolveUnmanagedDllToPath);
    }

    /// <summary>
    /// Creates a context for the restored packages of a project.
    /// </summary>
    /// <param name="packages">The packages.</param>
    public static ProjectLoadContext ForPackages(ProjectPackages packages)
    {
        ArgumentNullException.ThrowIfNull(packages);
        return new(x => packages.FindAssembly(x.Name ?? ""), packages.FindNative);
    }

    /// <inheritdoc/>
    protected override Assembly? Load(AssemblyName assemblyName)
    {
        // the output of a self-contained project has the runtime too, but its types, e.g. DbProviderFactory, must be the
        // ones of this process
        if (File.Exists(Path.Combine(RuntimeEnvironment.GetRuntimeDirectory(), assemblyName.Name + ".dll")))
            return null;

        return resolveAssembly(assemblyName) is { } path ? LoadFromAssemblyPath(path) : null;
    }

    /// <inheritdoc/>
    protected override IntPtr LoadUnmanagedDll(string unmanagedDllName)
    {
        return resolveNative(unmanagedDllName) is { } path ? LoadUnmanagedDllFromPath(path) : IntPtr.Zero;
    }
}
