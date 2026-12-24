#nullable enable
using System.IO;

namespace Serenity;

/// <summary>
/// An <see cref="IFileSystem"/> implementation that operates on the physical disk.
/// </summary>
public class PhysicalFileSystem : IFileSystem
{
    /// <inheritdoc/>
    public void CreateDirectory(string path)
    {
        Directory.CreateDirectory(path);
    }

    /// <inheritdoc/>
    public Stream CreateFile(string path, bool overwrite = true)
    {
        if (!overwrite && FileExists(path))
            throw new IOException("Target file exists!");

        // it may be created by another thread after the check, so an existing one must not be replaced here either
        return overwrite ? File.Create(path) :
            new FileStream(path, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None);
    }

    /// <inheritdoc/>
    public void DeleteDirectory(string path, bool recursive)
    {
        Directory.Delete(path, recursive);
    }

    /// <inheritdoc/>
    public void DeleteFile(string path)
    {
        File.Delete(path);
    }

    /// <inheritdoc/>
    public bool DirectoryExists(string path)
    {
        return Directory.Exists(path);
    }

    /// <inheritdoc/>
    public bool FileExists(string path)
    {
        return File.Exists(path);
    }

    /// <inheritdoc/>
    public string[] GetDirectories(string path, string searchPattern = "*", bool recursive = false)
    {
        return Directory.GetDirectories(path, searchPattern, recursive ? SearchOption.AllDirectories : SearchOption.TopDirectoryOnly);
    }

    /// <inheritdoc/>
    public string[] GetFiles(string path, string searchPattern = "*", bool recursive = false)
    {
        return Directory.GetFiles(path, searchPattern, recursive ? SearchOption.AllDirectories : SearchOption.TopDirectoryOnly);
    }

    /// <inheritdoc/>
    public long GetFileSize(string path)
    {
        return new FileInfo(path).Length;
    }

    /// <inheritdoc/>
    public string GetFullPath(string path)
    {
        return Path.GetFullPath(path);
    }

    /// <inheritdoc/>
    public DateTime GetLastWriteTimeUtc(string path)
    {
        return File.GetLastWriteTimeUtc(path);
    }

    /// <inheritdoc/>
    public string GetRelativePath(string relativeTo, string path)
    {
#if ISSOURCEGENERATOR
        return CodeGenerator.PathHelper.GetRelativePath(relativeTo, path);
#else
        return Path.GetRelativePath(relativeTo, path);
#endif
    }

    /// <inheritdoc/>
    public Stream OpenRead(string path)
    {
        return File.OpenRead(path);
    }

    /// <inheritdoc/>
    public byte[] ReadAllBytes(string path)
    {
        return File.ReadAllBytes(path);
    }

    /// <inheritdoc/>
    public string ReadAllText(string path, Encoding? encoding = null)
    {
        return encoding != null ?
            File.ReadAllText(path, encoding) :
            File.ReadAllText(path);
    }

    /// <inheritdoc/>
    public void WriteAllBytes(string path, byte[] content)
    {
        File.WriteAllBytes(path, content);
    }

    /// <inheritdoc/>
    public void WriteAllText(string path, string content, Encoding? encoding = null)
    {
        if (encoding != null)
        {
            File.WriteAllText(path, content, encoding);
            return;
        }

        File.WriteAllText(path, content);
    }

}
