using System.IO;
using System.Threading;

namespace Serenity.Web;

public class DiskUploadStorageMoreTests
{
    private const string Root = @"C:\uploads\";

    private static MemoryStream Stream(string content) => new(Encoding.UTF8.GetBytes(content));

    private static MockUploadStorage CreateStorage() =>
        new(new DiskUploadStorageOptions { RootPath = Root, RootUrl = "/upload/" });

    [Fact]
    public void Relative_RootPath_Is_Combined_With_BaseDirectory()
    {
        var storage = new DiskUploadStorage(new DiskUploadStorageOptions
        {
            RootPath = "relative-uploads",
            RootUrl = "/upload/"
        }, new MockDiskUploadFileSystem());

        Assert.Contains("relative-uploads", storage.RootPath);
    }

    [Fact]
    public void GetFileMetadata_Returns_Empty_For_Invalid_Json()
    {
        var storage = CreateStorage();
        storage.MockFileSystem.AddFile(Root + "a.jpg.meta", "not-json");

        Assert.Empty(storage.GetFileMetadata("a.jpg"));
    }

    [Fact]
    public void SetFileMetadata_Does_Nothing_For_Empty_NonOverwrite()
    {
        var storage = CreateStorage();
        using (var s = Stream("a"))
            storage.WriteFile("a.jpg", s, OverwriteOption.Overwrite);

        storage.SetFileMetadata("a.jpg", new Dictionary<string, string>(), false);
        Assert.Empty(storage.GetFileMetadata("a.jpg"));
    }

    [Fact]
    public void CopyFrom_Does_Not_Overwrite_A_File_With_The_Name_Of_A_Thumbnail()
    {
        var fileSystem = new MockDiskUploadFileSystem();
        var storage = new DiskUploadStorage(new() { RootPath = "/root", RootUrl = "/upload/" }, fileSystem);
        fileSystem.CreateDirectory("/root/docs");
        fileSystem.WriteAllText("/root/a.jpg", "image");
        fileSystem.WriteAllText("/root/a_t100x50.jpg", "thumb");
        fileSystem.WriteAllText("/root/docs/b_t100x50.jpg", "of another record");

        var target = storage.CopyFrom(storage, "a.jpg", "docs/b.jpg", OverwriteOption.AutoRename);

        Assert.Equal("docs/b (1).jpg", target);
        Assert.Equal("of another record", fileSystem.ReadAllText("/root/docs/b_t100x50.jpg"));
        Assert.Equal("thumb", fileSystem.ReadAllText("/root/docs/b (1)_t100x50.jpg"));
    }

    [Fact]
    public void CopyFrom_Copies_Thumbnails_And_Metadata()
    {
        var storage = CreateStorage();
        using (var s = Stream("a"))
            storage.WriteFile("a.jpg", s, OverwriteOption.Overwrite);
        using (var s = Stream("th"))
            storage.WriteFile("a_t100x100.jpg", s, OverwriteOption.Overwrite);
        storage.SetFileMetadata("a_t100x100.jpg", new Dictionary<string, string>
        {
            [FileMetadataKeys.IsThumbnail] = "true",
            ["k"] = "v"
        }, true);
        storage.SetFileMetadata("a.jpg", new Dictionary<string, string> { ["m"] = "n" }, true);

        var target = storage.CopyFrom(storage, "a.jpg", "b.jpg", OverwriteOption.Overwrite);

        Assert.Equal("b.jpg", target);
        Assert.True(storage.FileExists("b.jpg"));
        Assert.Equal("v", storage.GetFileMetadata("b_t100x100.jpg")["k"]);
        Assert.Equal("n", storage.GetFileMetadata("b.jpg")["m"]);
    }

    [Fact]
    public void DeleteFile_Deletes_Thumbnails()
    {
        var storage = CreateStorage();
        using (var s = Stream("a"))
            storage.WriteFile("a.jpg", s, OverwriteOption.Overwrite);
        using (var s = Stream("th"))
            storage.WriteFile("a_t100x100.jpg", s, OverwriteOption.Overwrite);

        storage.DeleteFile("a.jpg");

        Assert.False(storage.FileExists("a.jpg"));
        Assert.False(storage.FileExists("a_t100x100.jpg"));
    }

    [Fact]
    public void GetFiles_Excludes_Internal_Files()
    {
        var storage = CreateStorage();
        using (var s = Stream("a"))
            storage.WriteFile("a.jpg", s, OverwriteOption.Overwrite);
        storage.SetFileMetadata("a.jpg", new Dictionary<string, string> { ["k"] = "v" }, true);

        var files = storage.GetFiles("", "*.jpg");

        Assert.Contains("a.jpg", files);
        Assert.DoesNotContain(files, f => f.EndsWith(".meta"));
    }

    [Fact]
    public async Task WriteFile_WithAutoRename_KeepsTheContentOfAllTheUploadsWithTheSameName()
    {
        var root = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "Serenity_DiskUploadStorage_" + Guid.NewGuid().ToString("N"));
        try
        {
            var storage = new DiskUploadStorage(new() { RootPath = root, RootUrl = "/upload/" });
            var start = new ManualResetEventSlim();
            var writers = Enumerable.Range(0, 16).Select(i => Task.Run(() =>
            {
                start.Wait();
                using var stream = Stream("content " + i);
                return (Content: "content " + i, Path: storage.WriteFile("folder/same.txt", stream, OverwriteOption.AutoRename));
            })).ToArray();

            start.Set();
            var written = await Task.WhenAll(writers);

            Assert.Equal(written.Length, written.Select(x => x.Path).Distinct(StringComparer.OrdinalIgnoreCase).Count());
            Assert.All(written, x => Assert.Equal(x.Content, File.ReadAllText(System.IO.Path.Combine(root, x.Path))));
            Assert.Contains("folder/same.txt", written.Select(x => x.Path));
        }
        finally
        {
            if (Directory.Exists(root))
                Directory.Delete(root, recursive: true);
        }
    }
}
