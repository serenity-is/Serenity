namespace Serenity.IO;

/// <summary>
/// Contains helper functions for temporary files and folders.
/// </summary>
public class TemporaryFileHelper
{
    private static readonly TemporaryPhysicalFileSystem physicalFileSystem = new();

    /// <summary>
    /// A signature file that marks a folder as a temporary folder, ensuring that it
    /// actually contains temporary files and can be safely cleaned.
    /// </summary>
    public const string DefaultTemporaryCheckFile = ".temporary";

    /// <summary>
    /// By default, files older than this duration are cleared.
    /// </summary>
    public static readonly TimeSpan DefaultAutoExpireTime = TimeSpan.FromDays(1);

    /// <summary>
    /// By default, if more than this many files exist in a directory, the oldest ones over it are deleted, unless they
    /// are newer than <see cref="DefaultMinAgeForMaxFiles"/>.
    /// </summary>
    public const int DefaultMaxFilesInDirectory = 1000;

    /// <summary>
    /// By default, files newer than this duration are not deleted because of the number of files, as somebody may still
    /// have a form open that uses them, unless there are more than <see cref="DefaultMaxFilesOfAnyAge"/>.
    /// </summary>
    public static readonly TimeSpan DefaultMinAgeForMaxFiles = TimeSpan.FromHours(6);

    /// <summary>
    /// By default, if the files in a directory take more than this many bytes (10 GB), the oldest ones are deleted
    /// whatever their age is, so that the disk does not become full.
    /// </summary>
    public const long DefaultMaxTotalSize = 10L * 1024 * 1024 * 1024;

    /// <summary>
    /// By default, if more than this many files exist in a directory, the oldest ones over it are deleted whatever their
    /// age is, so that listing the directory does not become slow.
    /// </summary>
    public const int DefaultMaxFilesOfAnyAge = 50_000;

    /// <summary>
    /// Clears a folder based on the default conditions. See <see cref="DefaultAutoExpireTime"/>,
    /// <see cref="DefaultMaxFilesInDirectory"/>, <see cref="DefaultMinAgeForMaxFiles"/>,
    /// <see cref="DefaultMaxFilesOfAnyAge"/> and <see cref="DefaultMaxTotalSize"/>.
    /// </summary>
    /// <param name="directoryToClean">The folder to be cleared.</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    /// <remarks>
    /// If any errors occur during cleanup, they are ignored and do not raise an exception.
    /// Other errors might raise an exception. As errors are ignored, this method cannot
    /// guarantee that fewer than the specified number of files will remain in the folder
    /// after it ends.
    /// </remarks>
    public static void PurgeDirectoryDefault(string directoryToClean, ITemporaryFileSystem? fileSystem = null)
    {
        PurgeDirectory(directoryToClean, DefaultAutoExpireTime, DefaultMaxFilesInDirectory, DefaultTemporaryCheckFile,
            DefaultMinAgeForMaxFiles, DefaultMaxTotalSize, fileSystem);
    }

    /// <summary>
    /// Clears a folder based on the specified conditions.
    /// </summary>
    /// <param name="directoryToClean">The folder to be cleared.</param>
    /// <param name="autoExpireTime">Files with a creation time older than this are deleted. If passed as <see cref="TimeSpan.Zero"/>, time-based cleanup is skipped.</param>
    /// <param name="maxFilesInDirectory">If more than this number of files exist, files are deleted starting from oldest to newest. Passing <c>0</c> deletes all files; passing <c>-1</c> skips file-count-based cleanup.</param>
    /// <param name="checkFileName">The safety file to check. If specified and it does not exist, the operation is aborted.</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    /// <remarks>
    /// If any errors occur during cleanup, they are ignored and do not raise an exception.
    /// Other errors might raise an exception. As errors are ignored, this method cannot
    /// guarantee that fewer than the specified number of files will remain in the folder
    /// after it ends.
    /// </remarks>
    public static void PurgeDirectory(string directoryToClean,
        TimeSpan autoExpireTime, int maxFilesInDirectory, string checkFileName, ITemporaryFileSystem? fileSystem = null)
    {
        PurgeDirectory(directoryToClean, autoExpireTime, maxFilesInDirectory, checkFileName,
            minAgeForMaxFiles: TimeSpan.Zero, maxTotalSize: -1, fileSystem);
    }

    /// <summary>
    /// Clears a folder based on the specified conditions.
    /// </summary>
    /// <param name="directoryToClean">The folder to be cleared.</param>
    /// <param name="autoExpireTime">Files with a creation time older than this are deleted. If passed as <see cref="TimeSpan.Zero"/>, time-based cleanup is skipped.</param>
    /// <param name="maxFilesInDirectory">If more than this number of files exist, files are deleted starting from oldest to newest. Passing <c>0</c> deletes all files; passing <c>-1</c> skips file-count-based cleanup.</param>
    /// <param name="checkFileName">The safety file to check. If specified and it does not exist, the operation is aborted.</param>
    /// <param name="minAgeForMaxFiles">Files newer than this are not deleted because of <paramref name="maxFilesInDirectory"/>, unless it is <c>0</c>, or there are more than <see cref="DefaultMaxFilesOfAnyAge"/> files. Pass <see cref="TimeSpan.Zero"/> to delete files of any age.</param>
    /// <param name="maxTotalSize">If the files take more than this number of bytes, files are deleted starting from oldest to newest, whatever their age is. Passing <c>-1</c> skips size-based cleanup.</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    /// <remarks>
    /// If any errors occur during cleanup, they are ignored and do not raise an exception.
    /// Other errors might raise an exception. As errors are ignored, this method cannot
    /// guarantee that the folder is within the limits after it ends.
    /// </remarks>
    public static void PurgeDirectory(string directoryToClean,
        TimeSpan autoExpireTime, int maxFilesInDirectory, string checkFileName,
        TimeSpan minAgeForMaxFiles, long maxTotalSize, ITemporaryFileSystem? fileSystem = null)
    {
        fileSystem ??= physicalFileSystem;

        checkFileName ??= string.Empty;
        if (checkFileName.Length > 0)
        {
            checkFileName = fileSystem.GetFileName(checkFileName).Trim();
            if (!fileSystem.FileExists(fileSystem.Combine(directoryToClean, checkFileName)))
                return;
        }

        var expireByTime = autoExpireTime.Ticks != 0 && maxFilesInDirectory != 0;
        var limitTotalSize = maxTotalSize >= 0 && maxFilesInDirectory != 0;
        if (!expireByTime && !limitTotalSize && maxFilesInDirectory < 0)
            return;

        // the folder is only listed once, as it can have many files
        var files = fileSystem.GetTemporaryFileInfos(directoryToClean).ToList();

        // tries to delete the file, and returns true if it is gone
        bool delete(TemporaryFileInfo file)
        {
            if (checkFileName.Equals(file.Name, StringComparison.OrdinalIgnoreCase))
                return false;

            try
            {
                fileSystem.DeleteFile(file.FullName!);
                return true;
            }
            catch
            {
                return false;
            }
        }

        // if no time condition, or all files are to be deleted (maxFilesInDirectory = 0) 
        // no need for this part
        if (expireByTime)
        {
            // subtract limit from now and find lower limit for files to be deleted
            DateTime autoExpireLimit = DateTime.Now.Subtract(autoExpireTime);
            files.RemoveAll(x => x.CreationTime < autoExpireLimit && delete(x));
        }

        files.Sort((x, y) => x.CreationTime.CompareTo(y.CreationTime));

        // if maxFilesInDirectory is -1 than no count based deletion
        if (maxFilesInDirectory >= 0 && files.Count > maxFilesInDirectory)
        {
            var newestToDelete = maxFilesInDirectory != 0 && minAgeForMaxFiles > TimeSpan.Zero ?
                DateTime.Now.Subtract(minAgeForMaxFiles) : DateTime.MaxValue;

            // delete all before last "maxFilesInDirectory" files.
            var deleted = new HashSet<TemporaryFileInfo>();
            for (int i = 0; i < files.Count - maxFilesInDirectory &&
                (i < files.Count - DefaultMaxFilesOfAnyAge || files[i].CreationTime <= newestToDelete); i++)
            {
                if (delete(files[i]))
                    deleted.Add(files[i]);
            }

            files.RemoveAll(deleted.Contains);
        }

        if (limitTotalSize)
            PurgeByTotalSize(files, checkFileName, maxTotalSize, fileSystem, delete);
    }

    private static void PurgeByTotalSize(List<TemporaryFileInfo> files, string checkFileName, long maxTotalSize,
        ITemporaryFileSystem fileSystem, Func<TemporaryFileInfo, bool> delete)
    {
        long totalSize = 0;
        var sizes = new List<(TemporaryFileInfo File, long Size)>(files.Count);
        foreach (var file in files)
        {
            if (checkFileName.Equals(file.Name, StringComparison.OrdinalIgnoreCase))
                continue;

            try
            {
                var size = file.Size ?? fileSystem.GetFileSize(file.FullName!);
                totalSize += size;
                sizes.Add((file, size));
            }
            catch
            {
                // another request may have deleted it in the meantime
            }
        }

        foreach (var (file, size) in sizes)
        {
            if (totalSize <= maxTotalSize)
                return;

            if (delete(file))
                totalSize -= size;
        }
    }

    /// <summary>
    /// Tries to delete the file at the given path, ignoring any errors.
    /// </summary>
    /// <param name="filePath">The file to be deleted (can be <c>null</c>).</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    public static void TryDelete(string filePath, IFileSystem? fileSystem = null)
    {
        fileSystem ??= physicalFileSystem;

        if (fileSystem.FileExists(filePath))
            try
            {
                Delete(filePath, fileSystem);
            }
            catch
            {

            }
    }

    /// <summary>
    /// Deletes the file at the given path.
    /// </summary>
    /// <param name="filePath">The file to be deleted (can be <c>null</c>).</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    public static void Delete(string filePath, IFileSystem? fileSystem = null)
    {
        fileSystem ??= physicalFileSystem;

        if (fileSystem.FileExists(filePath))
            fileSystem.DeleteFile(filePath);
        filePath += ".delete";
        if (fileSystem.FileExists(filePath))
            try
            {
                fileSystem.DeleteFile(filePath);
            }
            catch
            {
            }
    }

    /// <summary>
    /// Deletes, tries to delete, or marks a file for deletion depending on the specified <see cref="DeleteType"/>.
    /// </summary>
    /// <param name="filePath">The file to be deleted (can be <c>null</c>).</param>
    /// <param name="type">The delete type.</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    public static void Delete(string filePath, DeleteType type, ITemporaryFileSystem? fileSystem = null)
    {
        if (type == DeleteType.Delete)
            Delete(filePath, fileSystem);
        else if (type == DeleteType.TryDelete)
            TryDelete(filePath, fileSystem);
        else
            TryDeleteOrMark(filePath, fileSystem);
    }

    /// <summary>
    /// Tries to delete a file, or marks it for deletion by <see cref="TryDeleteMarkedFiles"/>
    /// by creating a ".delete" file.
    /// </summary>
    /// <param name="filePath">The file to be deleted.</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    public static void TryDeleteOrMark(string filePath, ITemporaryFileSystem? fileSystem = null)
    {
        fileSystem ??= physicalFileSystem;
        TryDelete(filePath, fileSystem);
        if (fileSystem.FileExists(filePath))
        {
            try
            {
                string deleteFile = filePath + ".delete";
                long fileTime = fileSystem.GetLastWriteTimeUtc(filePath).ToFileTimeUtc();
                fileSystem.WriteAllText(deleteFile, fileTime.ToInvariant());
            }
            catch
            {
            }
        }
    }

    /// <summary>
    /// Tries to delete all files in a folder that were marked for deletion by <see cref="TryDeleteOrMark"/>.
    /// </summary>
    /// <param name="path">The path of the marked files to be deleted.</param>
    /// <param name="fileSystem">The file system to use, or <c>null</c> to use the physical file system.</param>
    public static void TryDeleteMarkedFiles(string path, ITemporaryFileSystem? fileSystem = null)
    {
        fileSystem ??= physicalFileSystem;

        if (!fileSystem.DirectoryExists(path))
            return;

        foreach (var name in fileSystem.GetFiles(path, "*.delete"))
        {
            try
            {
                string readLine = fileSystem.ReadAllText(name);
                string actualFile = name[0..^7];
                if (fileSystem.FileExists(actualFile))
                {
                    if (long.TryParse(readLine, out long fileTime))
                    {
                        if (fileTime == fileSystem.GetLastWriteTimeUtc(actualFile).ToFileTimeUtc())
                            TryDelete(actualFile, fileSystem);
                    }
                    TryDelete(name, fileSystem);
                }
                else
                    TryDelete(name, fileSystem);
            }
            catch
            {
            }
        }
    }

    /// <summary>
    /// Gets a 13 character random code that can be used safely in a file name.
    /// </summary>
    /// <returns>A random code.</returns>
    public static string RandomFileCode()
    {
        Guid guid = Guid.NewGuid();
        var guidBytes = guid.ToByteArray();
        var eightBytes = new byte[8];
        for (int i = 0; i < 8; i++)
            eightBytes[i] = (byte)(guidBytes[i] ^ guidBytes[i + 8]);
        return Base32.Encode(eightBytes);
    }
}