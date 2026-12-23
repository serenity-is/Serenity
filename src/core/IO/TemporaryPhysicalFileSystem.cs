#nullable enable

namespace Serenity;

/// <summary>
/// An <see cref="ITemporaryFileSystem"/> implementation that operates on the physical disk.
/// </summary>
public class TemporaryPhysicalFileSystem : PhysicalFileSystem, ITemporaryFileSystem
{
    /// <inheritdoc/>
    public TemporaryFileInfo[] GetTemporaryFileInfos(string path)
    {
        return [.. new System.IO.DirectoryInfo(path).GetFiles().Select(x => new TemporaryFileInfo
        {
            Name = x.Name,
            FullName = x.FullName,
            CreationTime = x.CreationTime,
            Size = TryGetSize(x)
        })];
    }

    private static long? TryGetSize(System.IO.FileInfo file)
    {
        try
        {
            return file.Length;
        }
        catch (System.IO.IOException)
        {
            // another request may have deleted it in the meantime
            return null;
        }
    }
}
