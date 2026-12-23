using Serenity.IO;

namespace Serenity.Web;

/// <summary>
/// Implementation of the <see cref="IDiskUploadFileSystem" />
/// </summary>
public class PhysicalDiskUploadFileSystem : PhysicalFileSystem, IDiskUploadFileSystem
{
    /// <inheritdoc/>
    public void TryDeleteMarkedFiles(string path)
    {
        TemporaryFileHelper.TryDeleteMarkedFiles(path, fileSystem: null);
    }

    /// <inheritdoc/>
    public void Delete(string path, DeleteType deleteType)
    {
        TemporaryFileHelper.Delete(path, deleteType, fileSystem: null);
    }

    /// <inheritdoc/>
    public void PurgeDirectory(string directoryToClean, TimeSpan? autoExpireTime = null, int? maxFilesInDirectory = null, string? checkFileName = null)
    {
        if (maxFilesInDirectory is null)
        {
            TemporaryFileHelper.PurgeDirectory(directoryToClean,
                autoExpireTime ?? TemporaryFileHelper.DefaultAutoExpireTime,
                TemporaryFileHelper.DefaultMaxFilesInDirectory,
                checkFileName ?? TemporaryFileHelper.DefaultTemporaryCheckFile,
                TemporaryFileHelper.DefaultMinAgeForMaxFiles,
                TemporaryFileHelper.DefaultMaxTotalSize,
                fileSystem: null);
            return;
        }

        // the number of files that the caller asks for, whatever their age is
        TemporaryFileHelper.PurgeDirectory(directoryToClean, 
            autoExpireTime ?? TemporaryFileHelper.DefaultAutoExpireTime, 
            maxFilesInDirectory.Value, 
            checkFileName ?? TemporaryFileHelper.DefaultTemporaryCheckFile,
            fileSystem: null);
    }

    /// <inheritdoc/>
    public void TryDeleteOrMark(string path)
    {
        TemporaryFileHelper.TryDeleteOrMark(path, fileSystem: null);
    }
}