using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;

namespace Serenity.Web.EsBuild;

internal class EsBuildDownloader(IEsBuildPlatformInfo? platformInfo = null, HttpClient? httpClient = null) : IEsBuildDownloader
{
    private readonly IEsBuildPlatformInfo platformInfo = platformInfo ?? new EsBuildPlatformInfo();
    private readonly HttpClient httpClient = httpClient ?? new HttpClient();
    private static readonly SemaphoreSlim sync = new(1);

    /// <summary>
    /// The time to wait for the answer of the server. It is short, as a request may wait for the minified file, and a
    /// firewall can drop the packets without an answer.
    /// </summary>
    internal TimeSpan ResponseTimeout { get; set; } = TimeSpan.FromSeconds(15);

    /// <summary>
    /// The time that the whole download can take, as the package has several megabytes.
    /// </summary>
    internal TimeSpan DownloadTimeout { get; set; } = TimeSpan.FromSeconds(60);

    public async Task<string> DownloadAsync(string? targetDirectory, string? version)
    {
        var executable = platformInfo.Platform switch
        {
            "win32" => "esbuild.exe",
            _ => "esbuild"
        };

        await sync.WaitAsync();
        try
        {
            var binString = $"{platformInfo.Platform}-{platformInfo.Architecture}";
            version ??= await GetLatestVersionAsync(binString);

            var targetDir = Path.Combine(targetDirectory ??
                Path.Combine(Directory.GetCurrentDirectory(), "esbuild"), version!);

            // earlier versions have downloaded the one of Linux to the same folder on macOS
            if (platformInfo.Platform == "darwin")
                targetDir = Path.Combine(targetDir, binString);

            var targetPath = Path.Combine(targetDir, executable);

            if (File.Exists(targetPath))
                return targetPath;

            if (!Directory.Exists(targetDir))
                Directory.CreateDirectory(targetDir);

            var url = $"https://registry.npmjs.org/@esbuild/{binString}/-/{binString}-{version}.tgz";

            var package = await DownloadPackageAsync(url);
            if (version == KnownLatestVersion && KnownHashes.TryGetValue(binString, out var hash) &&
                Convert.ToBase64String(SHA512.HashData(package)) != hash)
                throw new InvalidDataException("The downloaded esbuild package is not the expected one.");

            using var stream = new MemoryStream(package, writable: false);
            await using var gzip = new GZipStream(stream, CompressionMode.Decompress);
            using var ms = new MemoryStream();
            gzip.CopyTo(ms);
            ms.Seek(0, SeekOrigin.Begin);
            foreach (var entry in TarFileReader.EnumerateEntries(ms))
            {
                if (!entry.Name.EndsWith(executable))
                    continue;

                // moved to its place when it is complete, as another process can look for it at the same time
                var tempPath = Path.Combine(targetDir, Guid.NewGuid().ToString("N") + ".tmp");
                using (var fs = File.Create(tempPath))
                    TarFileReader.CopyEntryTo(ms, entry, fs);

                if (!OperatingSystem.IsWindows())
                {
                    try
                    {
                        File.SetUnixFileMode(tempPath,
                            UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute |
                            UnixFileMode.GroupRead | UnixFileMode.GroupWrite | UnixFileMode.GroupExecute |
                            UnixFileMode.OtherRead);
                    }
                    catch
                    {
                    }
                }

                try
                {
                    File.Move(tempPath, targetPath);
                }
                catch (IOException) when (File.Exists(targetPath))
                {
                    File.Delete(tempPath);
                }

                return targetPath;
            }
        }
        finally
        {
            sync.Release();
        }

        throw new Exception("Failed to find esbuild executable in the downloaded package.");
    }

    private async Task<byte[]> DownloadPackageAsync(string url)
    {
        using var cancellation = new CancellationTokenSource(ResponseTimeout);
        try
        {
            using var response = await httpClient.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, cancellation.Token);
            response.EnsureSuccessStatusCode();

            cancellation.CancelAfter(DownloadTimeout);
            return await response.Content.ReadAsByteArrayAsync(cancellation.Token);
        }
        catch (OperationCanceledException)
        {
            throw new TimeoutException($"The download of esbuild from {url} timed out.");
        }
    }

    public string Download(string? targetDirectory = null, string? version = null) => DownloadAsync(targetDirectory, version).Result;

    const string KnownLatestVersion = "0.28.2";

    // the sha512 integrity values of the packages of the version above in the npm registry
    internal static readonly Dictionary<string, string> KnownHashes = new()
    {
        ["darwin-arm64"] = "n4KqkOQrraxHJcgjM1RvwbigfQKIKJVpM7xp+KsxiyUSrRdIXnt73VhrPAx0fV44hgfmIVKjxMN9J1t5jySVkw==",
        ["darwin-x64"] = "uq6suIWYP37qzGddBKPw5QEQPi6HiLGsO7UmkpfyaYNQ3D+rN6w6WfwH+nuqcGXWvawGwxOEroO4YGnFh95azw==",
        ["linux-arm64"] = "pW4AC0P3it8c7do9MVM4p51FzHzdM/TZrerurgRcHJ2WTa1VQ1CIq18xncfpBJw4ojkiZZrKW2yIBWBP92j6Ug==",
        ["linux-x64"] = "4xTZr1FUmSoQW4XIWmit3tzQrUTZM+N3P0XV8xROKYF50XfI7xeO90+1bZvNwxIufQ9hDQVRJH5YhgPVF8A/HQ==",
        ["win32-arm64"] = "PIhhEkE9uPBleRBrQEJpUn7MBnibZzbGzYWPmY3x+YoVg/95zbjB4CxPPOQ8l5tYYM4mMaCthF8/1DIfBQQyWQ==",
        ["win32-x64"] = "5ebpxr3nWMzrL/rnUI755Jkuee0bHL/Gq0WTF9lvcpv73wAp5eu8MfBUgWK9bhWvZjj7yX8etf/8tI8Ney695g=="
    };

    public async Task<string> GetLatestVersionAsync(string binString)
    {
        return await Task.FromResult(KnownLatestVersion);
        // var response = await _httpClient.GetAsync($"https://registry.npmjs.org/{binString}/latest");
        // response.EnsureSuccessStatusCode();
        //
        // var content = await response.Content.ReadAsStringAsync();
        // using var jsonDocument = JsonDocument.Parse(content);
        // var version = jsonDocument.RootElement.GetProperty("version").GetString();
        // return version;
    }

    public string GetLatestVersionSync(string binString) => KnownLatestVersion;
}