using Serenity.IO;

namespace Serenity.Web;

/// <summary>
/// A subclass of <see cref="DiskUploadStorage"/> specialized for the temporary upload folder,
/// allowing to purge temporary files
/// </summary>
public class TempUploadStorage : DiskUploadStorage
{
    /// <summary>
    /// Initializes a new instance of the class.
    /// </summary>
    /// <param name="options">Upload storage options</param>
    /// <param name="fileSystem">File system</param>
    public TempUploadStorage(DiskUploadStorageOptions options, IDiskUploadFileSystem? fileSystem = null)
        : base(options, fileSystem)
    {
        EnsureCheckFile();
    }

    /// <summary>
    /// Creates the folder, and the file that marks it as a temporary one, if they are missing. Without the mark, which a
    /// folder that is copied, created by a script or emptied does not have, its old files would never be purged.
    /// </summary>
    private void EnsureCheckFile()
    {
        try
        {
            if (!fileSystem.DirectoryExists(RootPath))
                fileSystem.CreateDirectory(RootPath);

            var checkFile = fileSystem.Combine(RootPath, TemporaryFileHelper.DefaultTemporaryCheckFile);
            if (!fileSystem.FileExists(checkFile))
                fileSystem.WriteAllText(checkFile, "");
        }
        catch
        {
            // swallow exception as this causes startup errors
            // and application pool crashes if upload folder
            // can't be accessed, better to ignore
        }
    }

    /// <inheritdoc/>
    public override void PurgeTemporaryFiles()
    {
        EnsureCheckFile();
        fileSystem.PurgeDirectory(RootPath);
    }
}