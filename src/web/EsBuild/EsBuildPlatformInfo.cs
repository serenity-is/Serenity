namespace Serenity.Web.EsBuild;

internal class EsBuildPlatformInfo : IEsBuildPlatformInfo
{
    // Environment.OSVersion.Platform is Unix for macOS, too
    public string Platform => GetPlatform(OperatingSystem.IsWindows(), OperatingSystem.IsMacOS());

    internal static string GetPlatform(bool isWindows, bool isMacOS) =>
        isWindows ? "win32" : isMacOS ? "darwin" : "linux";

    public string Architecture => 
        System.Runtime.InteropServices.RuntimeInformation.OSArchitecture == System.Runtime.InteropServices.Architecture.Arm64 ? 
        "arm64" : Environment.Is64BitOperatingSystem ? "x64" : "x86";
}