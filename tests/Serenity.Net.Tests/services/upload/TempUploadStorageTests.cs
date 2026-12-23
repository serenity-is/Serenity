namespace Serenity.Web;

public class TempUploadStorageTests
{
    [Fact]
    public void Old_Files_Are_Purged_In_A_Folder_That_It_Did_Not_Create()
    {
        var root = System.IO.Directory.CreateTempSubdirectory("temp-upload-").FullName;
        try
        {
            var file = System.IO.Path.Combine(root, "old.txt");
            System.IO.File.WriteAllText(file, "x");
            System.IO.File.SetCreationTime(file, DateTime.Now.AddDays(-30));
            Assert.SkipUnless(System.IO.File.GetCreationTime(file) < DateTime.Now.AddDays(-29), "The creation time of a file can't be set on this system.");

            var storage = new TempUploadStorage(new() { RootPath = root, RootUrl = "/temporary/" });
            Assert.True(System.IO.File.Exists(System.IO.Path.Combine(root, ".temporary")));

            storage.PurgeTemporaryFiles();
            Assert.False(System.IO.File.Exists(file));
        }
        finally
        {
            System.IO.Directory.Delete(root, recursive: true);
        }
    }

    [Fact]
    public void The_Mark_Of_The_Folder_Is_Written_Again_When_It_Is_Deleted()
    {
        var fileSystem = new MockDiskUploadFileSystem();
        var storage = new TempUploadStorage(new() { RootPath = "/some/temporary", RootUrl = "/temporary/" }, fileSystem);
        var mark = fileSystem.Combine(storage.RootPath, ".temporary");
        Assert.True(fileSystem.FileExists(mark));

        fileSystem.DeleteFile(mark);
        storage.PurgeTemporaryFiles();
        Assert.True(fileSystem.FileExists(mark));
    }
}
