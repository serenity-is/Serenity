using Serenity.IO;

namespace Serenity.Web;

/// <summary>
/// A file system based upload storage implementation
/// </summary>
public class DiskUploadStorage : IUploadStorage
{
    /// <summary>
    /// Gets the file system.
    /// </summary>
    protected readonly IDiskUploadFileSystem fileSystem;

    /// <summary>
    /// Gets the root path for the uploads.
    /// </summary>
    public string RootPath { get; private set; }

    /// <summary>
    /// Gets the root URL for the uploads.
    /// </summary>
    public string RootUrl { get; private set; }
    
    /// <summary>
    /// Initializes a new instance of the class.
    /// </summary>
    /// <param name="options">Upload options</param>
    /// <param name="fileSystem">File system to use</param>
    /// <exception cref="ArgumentNullException"><paramref name="options"/> is <c>null</c>.</exception>
    public DiskUploadStorage(DiskUploadStorageOptions options, IDiskUploadFileSystem? fileSystem = null)
    {
        this.fileSystem = fileSystem ?? new PhysicalDiskUploadFileSystem();
        var opt = options ?? throw new ArgumentNullException(nameof(options));

        ArgumentException.ThrowIfNullOrWhiteSpace(opt.RootPath);
        ArgumentException.ThrowIfNullOrWhiteSpace(opt.RootUrl);

        RootUrl = opt.RootUrl;
        RootPath = opt.RootPath;

        if (!this.fileSystem.IsPathRooted(RootPath))
            RootPath = this.fileSystem.Combine(AppContext.BaseDirectory, PathHelper.ToPath(RootPath));
    }

    /// <summary>
    /// Gets the full path for the file
    /// </summary>
    /// <param name="path">File path</param>
    protected string FilePath(string path)
    {
        return PathHelper.SecureCombine(RootPath, PathHelper.ToPath(path));
    }

    /// <inheritdoc/>
    public string GetFileUrl(string path)
    {
        if (string.IsNullOrEmpty(path))
            throw new ArgumentNullException(nameof(path));

        if (IsInternalFile(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        path = PathHelper.ToUrl(path);

        // checked before it is encoded
        PathHelper.SecureCombine(RootUrl, path);

        return System.IO.Path.Combine(RootUrl, UploadPathHelper.EncodePath(path));
    }

    private bool IsInternalFile(string path)
    {
        // Windows ignores the dots and spaces at the end of a name
        return path != null && fileSystem.GetExtension(path.TrimEnd('.', ' '))?.ToLowerInvariant()?.Trim() == ".meta";
    }

    /// <summary>
    /// Returns true if the path is another name that the file system accepts for a file, e.g. the short one of Windows.
    /// The metadata, and so the permissions of a file, are only found by its own name.
    /// </summary>
    private bool IsAlternateName(string path)
    {
        if (string.IsNullOrEmpty(path))
            return false;

        if (!UploadPathHelper.HasCanonicalSegments(path))
            return true;

        // a file system in a database can take other letters as equal, and gives the path that the file is stored with here
        if (!("/" + PathHelper.ToUrl(fileSystem.GetFullPath(FilePath(path))))
            .EndsWith("/" + PathHelper.ToUrl(path), StringComparison.OrdinalIgnoreCase))
            return true;

        if (!OperatingSystem.IsWindows() || !path.Contains('~'))
            return false;

        var parts = path.Split('/', '\\');
        for (var i = 0; i < parts.Length - 1; i++)
            if (UploadPathHelper.LooksLikeShortName(parts[i]) &&
                !HasOwnName(string.Join('/', parts[..(i + 1)]), fileSystem.GetDirectories))
                return true;

        return UploadPathHelper.LooksLikeShortName(parts[^1]) && !HasOwnName(path, fileSystem.GetFiles);
    }

    /// <summary>
    /// Returns true if there is a file or folder that has the name itself, as such a name can also be a real one.
    /// </summary>
    private bool HasOwnName(string path, Func<string, string, bool, string[]> getEntries)
    {
        var fullPath = FilePath(path);
        var parent = fileSystem.GetDirectoryName(fullPath);
        var name = fileSystem.GetFileName(fullPath);
        return fileSystem.DirectoryExists(parent) && getEntries(parent, name, false)
            .Any(x => string.Equals(fileSystem.GetFileName(x), name, StringComparison.OrdinalIgnoreCase));
    }

    /// <inheritdoc/>
    public bool FileExists(string path)
    {
        return fileSystem.FileExists(FilePath(path)) && !IsInternalFile(path) && !IsAlternateName(path);
    }

    /// <inheritdoc/>
    public virtual IDictionary<string, string> GetFileMetadata(string path)
    {
        if (string.IsNullOrEmpty(path))
            throw new ArgumentNullException(nameof(path));

        if (IsInternalFile(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        var filePath = FilePath(path);
        var metaFile = filePath + ".meta";
        if (fileSystem.FileExists(metaFile))
        {
            var json = fileSystem.ReadAllText(metaFile)?.Trim();
            if (!string.IsNullOrEmpty(json) &&
                json[0] == '{' &&
                json[^1] == '}')
            {
                return JSON.Parse<Dictionary<string, string>>(json)!;
            }
        }

        return new Dictionary<string, string>();
    }

    /// <inheritdoc/>
    public virtual void SetFileMetadata(string path, IDictionary<string, string> metadata, bool overwriteAll)
    {
        ArgumentException.ThrowIfNullOrEmpty(path);
        ArgumentNullException.ThrowIfNull(metadata);

        if (IsInternalFile(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        var filePath = FilePath(path);
        var metaFile = filePath + ".meta";

        if (overwriteAll && metadata.Count == 0)
        {
            if (fileSystem.FileExists(metaFile))
                fileSystem.TryDeleteOrMark(metaFile);
        }
        else if (metadata.Count == 0)
            return;
        
        if (!overwriteAll && fileSystem.FileExists(metaFile))
        {
            var existing = GetFileMetadata(path);
            foreach (var x in metadata)
                existing[x.Key] = x.Value;
            metadata = existing;
        }

        fileSystem.WriteAllText(metaFile, JSON.StringifyIndented(metadata));
    }

    /// <inheritdoc/>
    public string CopyFrom(IUploadStorage store, string sourcePath, string targetPath, 
        OverwriteOption overwrite)
    {
        if (string.IsNullOrEmpty(sourcePath))
            throw new ArgumentNullException(sourcePath);

        if (IsInternalFile(sourcePath))
            throw new ArgumentOutOfRangeException(nameof(sourcePath));

        if (string.IsNullOrEmpty(targetPath))
            throw new ArgumentNullException(nameof(targetPath));

        if (IsInternalFile(targetPath))
            throw new ArgumentOutOfRangeException(nameof(targetPath));

        if (overwrite == OverwriteOption.AutoRename)
        {
            var suffixes = store.GetThumbnailFiles(sourcePath)
                .Select(x => UploadPathHelper.TryParseThumbSuffix(x, out _, out var suffix, out _, out _) ? suffix : null)
                .OfType<string>().ToArray();

            // the thumbnails must not overwrite a file either, as another one can have such a name itself
            if (suffixes.Length > 0)
                targetPath = UploadPathHelper.FindAvailableName(targetPath, path => IsNameTaken(path) ||
                    suffixes.Any(suffix => IsNameTaken(fileSystem.ChangeExtension(path, null) + suffix)));
        }

        var newFiles = new List<string>();
        using var source = store.OpenFile(sourcePath);
        targetPath = WriteFile(targetPath, source, overwrite);
        newFiles.Add(targetPath);
        try
        {
            var sourceBasePath = fileSystem.ChangeExtension(sourcePath, null);
            var targetBasePath = fileSystem.ChangeExtension(targetPath, null);

            foreach (var thumbPath in store.GetThumbnailFiles(sourcePath))
            {
                if (!UploadPathHelper.TryParseThumbSuffix(thumbPath, out _, out var suffix, out _, out _))
                    continue;

                using var src = store.OpenFile(thumbPath);
                var targetThumb = targetBasePath + suffix;
                targetThumb = WriteFile(targetThumb, src, OverwriteOption.Overwrite);
                newFiles.Add(targetThumb);
                var thumbMetadata = store.GetFileMetadata(thumbPath);
                if (thumbMetadata?.Count > 0)
                    SetFileMetadata(targetThumb, thumbMetadata, true);
            }

            var metadata = store.GetFileMetadata(sourcePath);
            if (metadata?.Count > 0)
                SetFileMetadata(targetPath, metadata, true);

            return targetPath;
        }
        catch
        {
            foreach (var newFile in newFiles)
                fileSystem.TryDeleteOrMark(FilePath(newFile));
            throw;
        }
    }

    /// <inheritdoc/>
    public string ArchiveFile(string path)
    {
        if (string.IsNullOrEmpty(path))
            throw new ArgumentNullException(nameof(path));

        if (IsInternalFile(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        string date = DateTime.UtcNow.ToString("yyyyMMdd", Invariants.DateTimeFormat);
        string dbHistoryFile = "history/" + date + "/" + Guid.NewGuid().ToString("N") + fileSystem.GetExtension(path);
        CopyFrom(this, path, dbHistoryFile, OverwriteOption.Disallowed);
        return dbHistoryFile;
    }

    /// <inheritdoc/>
    public void DeleteFile(string path)
    {
        if (string.IsNullOrEmpty(path))
            return;

        if (IsInternalFile(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        var fileName = PathHelper.SecureCombine(RootPath, PathHelper.ToPath(path));

        var folder = fileSystem.GetDirectoryName(fileName);
        fileSystem.TryDeleteMarkedFiles(folder);

        fileSystem.Delete(fileName, DeleteType.TryDeleteOrMark);

        foreach (var thumbFile in this.GetThumbnailFiles(path))
        {
            var thumbPath = fileSystem.Combine(folder, fileSystem.GetFileName(thumbFile));
            fileSystem.Delete(thumbPath, DeleteType.TryDeleteOrMark);
            fileSystem.Delete(thumbPath + UploadPathHelper.MetaFileExtension, DeleteType.TryDeleteOrMark);
        }

        fileSystem.Delete(fileName + UploadPathHelper.MetaFileExtension, DeleteType.TryDeleteOrMark);
    }

    /// <inheritdoc/>
    public long GetFileSize(string path)
    {
        if (string.IsNullOrEmpty(path))
            throw new ArgumentNullException(nameof(path));

        if (IsInternalFile(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        return fileSystem.GetFileSize(FilePath(path));
    }

    /// <inheritdoc/>
    public string[] GetFiles(string path, string searchPattern)
    {
        return [.. fileSystem.GetFiles(FilePath(path), searchPattern, recursive: true)
            .Where(x => !IsInternalFile(x))
            .Select(x => fileSystem.GetRelativePath(RootPath, x))];
    }

    /// <inheritdoc/>
    public System.IO.Stream OpenFile(string path)
    {
        if (IsInternalFile(path) || IsAlternateName(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        return fileSystem.OpenRead(FilePath(path));
    }

    /// <inheritdoc/>
    public virtual void PurgeTemporaryFiles()
    {
    }

    /// <inheritdoc/>
    public string WriteFile(string path, System.IO.Stream source, OverwriteOption overwrite)
    {
        if (string.IsNullOrEmpty(path))
            throw new ArgumentNullException(nameof(path));

        if (IsInternalFile(path))
            throw new ArgumentOutOfRangeException(nameof(path));

        var targetFullPath = FilePath(path);

        if (fileSystem.FileExists(targetFullPath))
        {
            if (overwrite == OverwriteOption.Disallowed)
                throw new System.IO.IOException($"Target file {path} exists in storage {GetType().FullName}");

            if (overwrite == OverwriteOption.AutoRename)
            {
                path = UploadPathHelper.FindAvailableName(path, IsNameTaken);
                targetFullPath = FilePath(path);
            }
        }

        var targetDir = fileSystem.GetDirectoryName(targetFullPath);
        if (!fileSystem.DirectoryExists(targetDir))
            fileSystem.CreateDirectory(targetDir);

        using var targetStream = CreateTargetFile(ref path, targetFullPath, overwrite);
        source.CopyTo(targetStream);

        return path;
    }

    /// <summary>
    /// Returns true if a new file can't have the path. Unlike <see cref="FileExists"/>, also for one that the file system
    /// only takes as equal to the path of a file.
    /// </summary>
    private bool IsNameTaken(string path) => fileSystem.FileExists(FilePath(path));

    private System.IO.Stream CreateTargetFile(ref string path, string targetFullPath, OverwriteOption overwrite)
    {
        var requestedPath = path;
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return fileSystem.CreateFile(targetFullPath, overwrite: overwrite == OverwriteOption.Overwrite);
            }
            catch (System.IO.IOException) when (overwrite == OverwriteOption.AutoRename && attempt < 100 &&
                fileSystem.FileExists(targetFullPath))
            {
                // another upload took the name after it was found to be available
                path = UploadPathHelper.FindAvailableName(requestedPath, IsNameTaken);
                targetFullPath = FilePath(path);
            }
        }
    }
}