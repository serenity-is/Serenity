using MockFile = System.IO.Abstractions.TestingHelpers.MockFileData;

namespace Serenity.IO;

public class TemporaryFileHelperTests
{
    [Fact]
    public void DefaultTemporaryCheckFile_Is_Dot_Temporary()
    {
        Assert.Equal(".temporary", TemporaryFileHelper.DefaultTemporaryCheckFile);
    }

    [Fact]
    public void DefaultAutoExpireTime_IsOneDay()
    {
        Assert.Equal(TimeSpan.FromDays(1), TemporaryFileHelper.DefaultAutoExpireTime);
    }

    [Fact]
    public void DefaultMaxFilesInDirectory_Is1000()
    {
        Assert.Equal(1000, TemporaryFileHelper.DefaultMaxFilesInDirectory);
    }

    [Fact]
    public void DefaultMaxFilesOfAnyAge_Is50000()
    {
        Assert.Equal(50_000, TemporaryFileHelper.DefaultMaxFilesOfAnyAge);
    }

    [Fact]
    public void PurgeDirectoryDefault_ThrowsArgumentNull_IfDirectoryToCleanIsNull()
    {
        Assert.Throws<ArgumentNullException>(() => TemporaryFileHelper.PurgeDirectoryDefault(null, new TemporaryPhysicalFileSystem()));
    }

    [Fact]
    public void PurgeDirectoryDefault_UsesPhysicalFileSystem_IfFileSystemArgumentIsNull()
    {
        var tempPath = System.IO.Path.Combine(System.IO.Path.GetTempPath(), System.IO.Path.GetTempFileName());
        System.IO.File.Delete(tempPath);
        System.IO.Directory.CreateDirectory(tempPath);
        System.IO.File.WriteAllBytes(System.IO.Path.Combine(tempPath, ".temporary"), []);
        System.IO.File.WriteAllBytes(System.IO.Path.Combine(tempPath, "deleteme"), []);
        System.IO.File.SetCreationTime(System.IO.Path.Combine(tempPath, "deleteme"), DateTime.Now.AddDays(-99999));
        Assert.Equal(2L, System.IO.Directory.GetFiles(tempPath).Length);
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.Zero, maxFilesInDirectory: 0, ".temporary", fileSystem: null);
        var x = Assert.Single(System.IO.Directory.GetFiles(tempPath));
        Assert.Equal(".temporary", System.IO.Path.GetFileName(x));
    }

    [Fact]
    public void PurgeDirectory_UsesPhysicalFileSystem_IfFileSystemArgumentIsNull()
    {
        var tempPath = System.IO.Path.Combine(System.IO.Path.GetTempPath(), System.IO.Path.GetTempFileName());
        System.IO.File.Delete(tempPath);
        System.IO.Directory.CreateDirectory(tempPath);
        System.IO.File.WriteAllBytes(System.IO.Path.Combine(tempPath, ".temporary"), []);
        System.IO.File.WriteAllBytes(System.IO.Path.Combine(tempPath, "deleteme"), []);
        Assert.Equal(2L, System.IO.Directory.GetFiles(tempPath).Length);
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.Zero, maxFilesInDirectory: 0, ".temporary", fileSystem: null);
        var x = Assert.Single(System.IO.Directory.GetFiles(tempPath));
        Assert.Equal(".temporary", System.IO.Path.GetFileName(x));
    }

    private static MockTemporaryFileSystem CreateTestFileSystem()
    {
        var fileSystem = new MockTemporaryFileSystem();
        var tempPath = fileSystem.Combine(fileSystem.Path.GetTempPath(), fileSystem.Path.GetRandomFileName());
        fileSystem.File.Delete(tempPath);
        fileSystem.Directory.CreateDirectory(tempPath);
        fileSystem.Directory.SetCurrentDirectory(tempPath);
        fileSystem.AddFile(".temporary", new MockFile([]));
        return fileSystem;
    }

    [Fact]
    public void PurgeDirectoryDefault_SkipsPurge_IfNoDotTemporaryFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.DeleteFile(".temporary");
        fileSystem.AddFile("file1.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-2) });
        fileSystem.AddFile("file2.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-3) });
        fileSystem.AddFile("file3.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-23) });
        fileSystem.AddFile("file4.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(1) });
        TemporaryFileHelper.PurgeDirectoryDefault(tempPath, fileSystem);
        Assert.Collection(fileSystem.GetFiles(tempPath)
            .Select(fileSystem.GetFileName)
            .OrderBy(x => x, StringComparer.Ordinal),
            x => Assert.Equal("file1.txt", x),
            x => Assert.Equal("file2.txt", x),
            x => Assert.Equal("file3.txt", x),
            x => Assert.Equal("file4.txt", x));
    }

    [Fact]
    public void PurgeDirectoryDefault_DeletesFilesOlderThanOneDay()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file1.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-2) });
        fileSystem.AddFile("file2.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-3) });
        fileSystem.AddFile("file3.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-23) });
        fileSystem.AddFile("file4.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(1) });
        TemporaryFileHelper.PurgeDirectoryDefault(tempPath, fileSystem);
        Assert.Collection(fileSystem.GetFiles(tempPath)
            .Select(fileSystem.GetFileName)
            .OrderBy(x => x, StringComparer.Ordinal),
            x => Assert.Equal(".temporary", x),
            x => Assert.Equal("file3.txt", x),
            x => Assert.Equal("file4.txt", x));
    }

    [Fact]
    public void PurgeDirectoryDefault_DeletesFilesIfMoreThan1000()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        for (var i = 1; i <= 1002; i++)
            fileSystem.AddFile($"file{i:0000}.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-12).AddSeconds(i) });
        TemporaryFileHelper.PurgeDirectoryDefault(tempPath, fileSystem);
        var files = fileSystem.GetFiles(tempPath)
            .Select(fileSystem.GetFileName)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToArray();

        Assert.Equal(1000, files.Length);
        Assert.Equal(".temporary", files[0]);
        Assert.Equal("file0004.txt", files[1]);
        Assert.Equal("file1002.txt", files[^1]);
    }

    [Fact]
    public void PurgeDirectoryDefault_KeepsNewFiles_IfMoreThan1000()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        for (var i = 1; i <= 3; i++)
            fileSystem.AddFile($"old{i:0000}.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-12) });
        for (var i = 1; i <= 1200; i++)
            fileSystem.AddFile($"new{i:0000}.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-3).AddSeconds(i) });

        TemporaryFileHelper.PurgeDirectoryDefault(tempPath, fileSystem);

        var files = fileSystem.GetFiles(tempPath).Select(fileSystem.GetFileName).ToArray();
        Assert.Equal(1200, files.Count(x => x.StartsWith("new")));
        Assert.DoesNotContain(files, x => x.StartsWith("old"));
    }

    /// <summary>Adds files that are newer than 6 hours, starting with the oldest one.</summary>
    private static void AddNewFiles(MockTemporaryFileSystem fileSystem, int count)
    {
        var start = DateTime.Now.AddHours(-3);
        for (var i = 1; i <= count; i++)
            fileSystem.AddFile($"file{i:00000}.txt", new MockFile([]) { CreationTime = start.AddMilliseconds(i) });
    }

    [Fact]
    public void PurgeDirectoryDefault_DeletesOldestNewFiles_IfMoreThan50000()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        string[] files() => [.. fileSystem.GetFiles(tempPath).Select(fileSystem.GetFileName).Order(StringComparer.Ordinal)];

        // 50,000 with the check file
        AddNewFiles(fileSystem, 49_999);
        TemporaryFileHelper.PurgeDirectoryDefault(tempPath, fileSystem);
        Assert.Equal(50_000, files().Length);

        fileSystem.AddFile("new1.txt", new MockFile([]));
        fileSystem.AddFile("new2.txt", new MockFile([]));
        TemporaryFileHelper.PurgeDirectoryDefault(tempPath, fileSystem);

        var left = files();
        Assert.Equal(50_000, left.Length);
        Assert.Equal([".temporary", "file00003.txt"], left[..2]);
        Assert.Equal(["new1.txt", "new2.txt"], left[^2..]);
    }

    [Theory]
    [InlineData(50_005, true, 50_005)]
    [InlineData(50_005, false, 50_005)]
    [InlineData(-1, true, 50_010)]
    public void PurgeDirectory_KeepsMoreThan50000Files_IfTheCallerAllowsThem(int maxFilesInDirectory, bool withMinAge, int expected)
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        AddNewFiles(fileSystem, 50_009);

        if (withMinAge)
            TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromDays(1), maxFilesInDirectory, ".temporary",
                TimeSpan.FromHours(6), maxTotalSize: -1, fileSystem);
        else
            TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromDays(1), maxFilesInDirectory, ".temporary", fileSystem);

        Assert.Equal(expected, fileSystem.GetFiles(tempPath).Length);
    }

    [Fact]
    public void PurgeDirectory_DeletesOldestFiles_IfTheyTakeMoreThanTotalSize()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        for (var i = 1; i <= 5; i++)
            fileSystem.AddFile($"file{i}.txt", new MockFile(new byte[100]) { CreationTime = DateTime.Now.AddMinutes(-10 + i) });

        void purge(long maxTotalSize) => TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromDays(1), 1000,
            ".temporary", TimeSpan.FromHours(6), maxTotalSize, fileSystem);
        string[] files() => [.. fileSystem.GetFiles(tempPath).Select(fileSystem.GetFileName).Order(StringComparer.Ordinal)];

        purge(-1);
        purge(500);
        Assert.Equal(6, files().Length);

        purge(250);
        Assert.Equal([".temporary", "file4.txt", "file5.txt"], files());
    }

    [Fact]
    public void PurgeDirectory_DeletesOldestFiles_IfTheyTakeMoreThanTotalSize_InPhysicalFileSystem()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "The creation time of a file can't be set on other systems.");

        var root = System.IO.Directory.CreateTempSubdirectory("purge-").FullName;
        try
        {
            System.IO.File.WriteAllBytes(System.IO.Path.Combine(root, ".temporary"), []);
            for (var i = 1; i <= 5; i++)
            {
                var file = System.IO.Path.Combine(root, $"file{i}.txt");
                System.IO.File.WriteAllBytes(file, new byte[100]);
                System.IO.File.SetCreationTime(file, DateTime.Now.AddMinutes(-10 + i));
            }

            TemporaryFileHelper.PurgeDirectory(root, TimeSpan.FromDays(1), 1000, ".temporary", TimeSpan.FromHours(6), 250);

            Assert.Equal([".temporary", "file4.txt", "file5.txt"],
                System.IO.Directory.GetFiles(root).Select(System.IO.Path.GetFileName).Order(StringComparer.Ordinal));
        }
        finally
        {
            System.IO.Directory.Delete(root, recursive: true);
        }
    }

    private sealed class CountingFileSystem : TemporaryPhysicalFileSystem, ITemporaryFileSystem
    {
        public int Lists;
        public int Sizes;

        TemporaryFileInfo[] ITemporaryFileSystem.GetTemporaryFileInfos(string path)
        {
            Lists++;
            return GetTemporaryFileInfos(path);
        }

        long IFileSystem.GetFileSize(string path)
        {
            Sizes++;
            return GetFileSize(path);
        }
    }

    [Fact]
    public void PurgeDirectory_Lists_The_Folder_Once()
    {
        var root = System.IO.Directory.CreateTempSubdirectory("purge-").FullName;
        try
        {
            System.IO.File.WriteAllBytes(System.IO.Path.Combine(root, ".temporary"), []);
            for (var i = 0; i < 3; i++)
                System.IO.File.WriteAllBytes(System.IO.Path.Combine(root, $"file{i}.txt"), new byte[100]);

            var fileSystem = new CountingFileSystem();
            TemporaryFileHelper.PurgeDirectoryDefault(root, fileSystem);

            Assert.Equal(1, fileSystem.Lists);
            Assert.Equal(0, fileSystem.Sizes);
            Assert.Equal(4, System.IO.Directory.GetFiles(root).Length);
        }
        finally
        {
            System.IO.Directory.Delete(root, recursive: true);
        }
    }

    [Fact]
    public void PurgeDirectory_DeletesFiles_IfOlderThanSpecifiedTime()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file1.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-2) });
        fileSystem.AddFile("file2.txt", new MockFile([]) { CreationTime = DateTime.Now.AddMinutes(-65) });
        fileSystem.AddFile("file3.txt", new MockFile([]) { CreationTime = DateTime.Now.AddMinutes(-30) });
        fileSystem.AddFile("file4.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(1) });
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromHours(1), 999999, ".temporary", fileSystem);
        Assert.Collection(fileSystem.GetFiles(tempPath)
            .Select(fileSystem.GetFileName)
            .OrderBy(x => x, StringComparer.Ordinal),
            x => Assert.Equal(".temporary", x),
            x => Assert.Equal("file3.txt", x),
            x => Assert.Equal("file4.txt", x));
    }

    [Fact]
    public void PurgeDirectory_DeletesFiles_IfMoreThanSpecifiedCount()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        for (var i = 1; i <= 12; i++)
            fileSystem.AddFile($"file{i:00}.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-2).AddSeconds(i) });
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.Zero, 10, ".temporary", fileSystem);
        var files = fileSystem.GetFiles(tempPath)
            .Select(fileSystem.GetFileName)
            .OrderBy(x => x, StringComparer.Ordinal)
            .ToArray();

        Assert.Equal(10, files.Length);
        Assert.Equal(".temporary", files[0]);
        Assert.Equal("file04.txt", files[1]);
        Assert.Equal("file12.txt", files[^1]);
    }

    [Fact]
    public void PurgeDirectoryDefault_SkipsPurge_IfNoSpecifiedCheckFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file1.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-2) });
        fileSystem.AddFile("file2.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-3) });
        fileSystem.AddFile("file3.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-23) });
        fileSystem.AddFile("file4.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(1) });
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromMinutes(5), 1, ".checkme", fileSystem);
        Assert.Collection(fileSystem.GetFiles(tempPath)
            .Select(fileSystem.GetFileName)
            .OrderBy(x => x, StringComparer.Ordinal),
            x => Assert.Equal(".temporary", x),
            x => Assert.Equal("file1.txt", x),
            x => Assert.Equal("file2.txt", x),
            x => Assert.Equal("file3.txt", x),
            x => Assert.Equal("file4.txt", x));
    }

    [Fact]
    public void PurgeDirectory_DoesNotSkipPurge_IfNullSpecifiedAsCheckFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file1.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-2) });
        fileSystem.AddFile("file2.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-3) });
        fileSystem.AddFile("file3.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-23) });
        fileSystem.AddFile("file4.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(1) });
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromHours(1), 1, checkFileName: null, fileSystem);
        var x = Assert.Single(fileSystem.GetFiles(tempPath).Select(fileSystem.GetFileName));
        Assert.Equal("file4.txt", x);
    }

    [Fact]
    public void PurgeDirectory_DoesNotSkipPurge_IfEmptySpecifiedAsCheckFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file1.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-2) });
        fileSystem.AddFile("file2.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-3) });
        fileSystem.AddFile("file3.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-23) });
        fileSystem.AddFile("file4.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(1) });
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromHours(1), 1, checkFileName: "", fileSystem);
        var x = Assert.Single(fileSystem.GetFiles(tempPath).Select(fileSystem.GetFileName));
        Assert.Equal("file4.txt", x);
    }

    [Fact]
    public void PurgeDirectory_IgnoresError_DuringDelete()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file1.cantdeletethis", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-2) });
        fileSystem.AddFile("file2.txt", new MockFile([]) { CreationTime = DateTime.Now.AddDays(-3) });
        fileSystem.AddFile("file3.cantdeletethis", new MockFile([]) { CreationTime = DateTime.Now.AddHours(-23) });
        fileSystem.AddFile("file4.txt", new MockFile([]) { CreationTime = DateTime.Now.AddHours(1) });
        TemporaryFileHelper.PurgeDirectory(tempPath, TimeSpan.FromDays(1), 2, checkFileName: ".temporary", fileSystem);
        Assert.Collection(fileSystem.GetFiles(tempPath)
            .Select(fileSystem.GetFileName)
            .OrderBy(x => x, StringComparer.Ordinal),
            x => Assert.Equal(".temporary", x),
            x => Assert.Equal("file1.cantdeletethis", x),
            x => Assert.Equal("file3.cantdeletethis", x),
            x => Assert.Equal("file4.txt", x));
    }

    [Fact]
    public void TryDelete_DeletesExistingFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file.txt", new MockFile([]));
        TemporaryFileHelper.TryDelete(fileSystem.Combine(tempPath, "file.txt"), fileSystem);
        Assert.False(fileSystem.FileExists(fileSystem.Combine(tempPath, "file.txt")));
    }

    [Fact]
    public void TryDelete_IgnoresMissingFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        TemporaryFileHelper.TryDelete(fileSystem.Combine(tempPath, "missing.txt"), fileSystem);
    }

    [Fact]
    public void Delete_DeletesFileAndDeleteMarker()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file.txt", new MockFile([]));
        fileSystem.AddFile("file.txt.delete", new MockFile([]));
        TemporaryFileHelper.Delete(fileSystem.Combine(tempPath, "file.txt"), fileSystem);
        Assert.False(fileSystem.FileExists(fileSystem.Combine(tempPath, "file.txt")));
        Assert.False(fileSystem.FileExists(fileSystem.Combine(tempPath, "file.txt.delete")));
    }

    [Fact]
    public void Delete_WithDeleteType_DeletesFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file.txt", new MockFile([]));
        TemporaryFileHelper.Delete(fileSystem.Combine(tempPath, "file.txt"), DeleteType.Delete, fileSystem);
        Assert.False(fileSystem.FileExists(fileSystem.Combine(tempPath, "file.txt")));
    }

    [Fact]
    public void Delete_WithTryDeleteType_DeletesFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file.txt", new MockFile([]));
        TemporaryFileHelper.Delete(fileSystem.Combine(tempPath, "file.txt"), DeleteType.TryDelete, fileSystem);
        Assert.False(fileSystem.FileExists(fileSystem.Combine(tempPath, "file.txt")));
    }

    [Fact]
    public void Delete_WithTryDeleteOrMarkType_MarksFile()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file.cantdeletethis", new MockFile([]));
        TemporaryFileHelper.Delete(fileSystem.Combine(tempPath, "file.cantdeletethis"), DeleteType.TryDeleteOrMark, fileSystem);
        Assert.True(fileSystem.FileExists(fileSystem.Combine(tempPath, "file.cantdeletethis.delete")));
    }

    [Fact]
    public void TryDeleteOrMark_CreatesDeleteMarker()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        fileSystem.AddFile("file.cantdeletethis", new MockFile([]));
        TemporaryFileHelper.TryDeleteOrMark(fileSystem.Combine(tempPath, "file.cantdeletethis"), fileSystem);
        Assert.True(fileSystem.FileExists(fileSystem.Combine(tempPath, "file.cantdeletethis.delete")));
    }

    [Fact]
    public void TryDeleteMarkedFiles_DeletesMarkedFiles()
    {
        var fileSystem = CreateTestFileSystem();
        var tempPath = fileSystem.Directory.GetCurrentDirectory();
        var filePath = fileSystem.Combine(tempPath, "file.txt");
        fileSystem.AddFile("file.txt", new MockFile([]));
        var fileTime = fileSystem.GetLastWriteTimeUtc(filePath).ToFileTimeUtc();
        fileSystem.AddFile("file.txt.delete", new MockFile(fileTime.ToInvariant()));

        TemporaryFileHelper.TryDeleteMarkedFiles(tempPath, fileSystem);
        Assert.False(fileSystem.FileExists(filePath));
        Assert.False(fileSystem.FileExists(filePath + ".delete"));
    }

    [Fact]
    public void TryDeleteMarkedFiles_DoesNothing_IfDirectoryDoesNotExist()
    {
        var fileSystem = CreateTestFileSystem();
        TemporaryFileHelper.TryDeleteMarkedFiles(fileSystem.Combine("C:/", "Missing"), fileSystem);
    }

    [Fact]
    public void RandomFileCode_Returns13CharacterCode()
    {
        var code = TemporaryFileHelper.RandomFileCode();
        Assert.Equal(13, code.Length);
        Assert.NotEqual(code, TemporaryFileHelper.RandomFileCode());
    }
}