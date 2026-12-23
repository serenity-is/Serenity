using Microsoft.Extensions.Logging;
using Serenity.IO;

namespace Serenity.Web;

/// <summary>
/// A subclass of <see cref="DiskUploadStorage"/> specialized for the temporary upload folder,
/// allowing to purge temporary files
/// </summary>
public class TempUploadStorage : DiskUploadStorage
{
    // in milliseconds, as listing a folder with many files for each upload takes time
    private const int PurgeInterval = 30000;

    private readonly ILogger? logger;
    private long nextPurge;
    private bool hasWarned;

    /// <summary>
    /// Initializes a new instance of the class.
    /// </summary>
    /// <param name="options">Upload storage options</param>
    /// <param name="fileSystem">File system</param>
    /// <param name="logger">Logger</param>
    public TempUploadStorage(DiskUploadStorageOptions options, IDiskUploadFileSystem? fileSystem = null, ILogger? logger = null)
        : base(options, fileSystem)
    {
        this.logger = logger;
        EnsureCheckFile();
    }

    /// <summary>
    /// Creates the folder, and the file that marks it as a temporary one, if they are missing. Without the mark, which a
    /// folder that is created by a script or emptied does not have, its old files would never be purged. One that already
    /// has files is not marked, as they were never deleted before, and something else may use them.
    /// </summary>
    private void EnsureCheckFile()
    {
        try
        {
            if (!fileSystem.DirectoryExists(RootPath))
                fileSystem.CreateDirectory(RootPath);

            var checkFile = fileSystem.Combine(RootPath, TemporaryFileHelper.DefaultTemporaryCheckFile);
            if (fileSystem.FileExists(checkFile))
                return;

            if (fileSystem.GetFiles(RootPath, "*", recursive: false).Length == 0)
                fileSystem.WriteAllText(checkFile, "");
            else if (!hasWarned)
            {
                hasWarned = true;
                logger?.LogWarning("The files in the temporary upload folder {path} are not purged, as it has files but no {checkFile} " +
                    "file. Create an empty file with this name in it, if the files that are older than a day can be deleted.",
                    RootPath, TemporaryFileHelper.DefaultTemporaryCheckFile);
            }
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
        var now = Environment.TickCount64;
        var next = Interlocked.Read(ref nextPurge);
        if (now < next || Interlocked.CompareExchange(ref nextPurge, now + PurgeInterval, next) != next)
            return;

        EnsureCheckFile();
        fileSystem.PurgeDirectory(RootPath);
    }
}