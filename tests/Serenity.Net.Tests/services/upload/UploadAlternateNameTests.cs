namespace Serenity.Web;

public class UploadAlternateNameTests
{
    [Theory]
    [InlineData("a/b.txt.")]
    [InlineData("a/b.txt ")]
    [InlineData("a./b.txt")]
    [InlineData("a /b.txt")]
    [InlineData("a/b.txt\u00A0")]
    [InlineData("a\u2003/b.txt")]
    [InlineData("a//b.txt")]
    [InlineData("a\\\\b.txt")]
    [InlineData("a/./b.txt")]
    [InlineData("a/")]
    public void CheckFileNameSecurity_Refuses_Other_Spellings(string path)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => UploadPathHelper.CheckFileNameSecurity(path));
    }

    [Theory]
    [InlineData("a/b.txt")]
    [InlineData("a\\b.txt")]
    [InlineData(".a/b c.txt")]
    [InlineData("00000/00000001_abc~1.txt")]
    public void CheckFileNameSecurity_Accepts_Normal_Names(string path)
    {
        UploadPathHelper.CheckFileNameSecurity(path);
    }

    [Theory]
    [InlineData("REPORT~1.PDF", true)]
    [InlineData("a~12", true)]
    [InlineData("REPORT~1.jpeg", false)]
    [InlineData("REPORTS~1.PDF", false)]
    [InlineData("a~b.pdf", false)]
    [InlineData("~1.pdf", false)]
    [InlineData("report.pdf", false)]
    public void LooksLikeShortName_Knows_The_Form(string name, bool expected)
    {
        Assert.Equal(expected, UploadPathHelper.LooksLikeShortName(name));
    }

    [Fact]
    public void The_Metadata_File_Is_Not_Read_By_Another_Spelling()
    {
        var storage = new MockUploadStorage();
        storage.MockFileSystem.WriteAllText("a.txt", "x");
        storage.MockFileSystem.WriteAllText("a.txt.meta", "{}");

        Assert.True(storage.FileExists("a.txt"));
        foreach (var name in new[] { "a.txt.meta", "a.txt.meta.", "a.txt.meta ", "a.txt.meta\u00A0", "a.txt.", "a.txt\\.", "a.txt\u00A0" })
        {
            Assert.False(storage.FileExists(name));
            Assert.Throws<ArgumentOutOfRangeException>(() => storage.OpenFile(name));
        }
    }

    /// <summary>
    /// Has only one file, and finds it by any name without a number, as a database can do for the letters that its
    /// collation takes as equal.
    /// </summary>
    private class LooseFileSystem(string storedPath) : MockDiskUploadFileSystem, IDiskUploadFileSystem
    {
        bool IFileSystem.FileExists(string path) => !path.Contains("(1)");
        string IFileSystem.GetFullPath(string path) => storedPath;
        System.IO.Stream IFileSystem.OpenRead(string path) => new System.IO.MemoryStream();
    }

    [Fact]
    public void A_New_File_Does_Not_Get_A_Name_That_Another_File_Is_Found_By()
    {
        var storage = new MockUploadStorage(fs: new LooseFileSystem("/Docs/a.txt"));

        using var stream = new System.IO.MemoryStream([1]);
        Assert.Equal("Docs/\uFF41 (1).txt", storage.WriteFile("Docs/\uFF41.txt", stream, OverwriteOption.AutoRename));
    }

    [Theory]
    [InlineData("Docs/a.txt", true)]
    [InlineData("docs\\A.txt", true)]
    [InlineData("\uFF24ocs/a.txt", false)]
    [InlineData("Docs/\uFF41.txt", false)]
    [InlineData(" Docs/a.txt", false)]
    [InlineData("Docs/ a.txt", false)]
    [InlineData("ocs/a.txt", false)]
    public void A_File_Is_Only_Read_By_The_Name_It_Is_Stored_With(string path, bool expected)
    {
        var storage = new MockUploadStorage(fs: new LooseFileSystem("/Docs/a.txt"));

        Assert.Equal(expected, storage.FileExists(path));
        if (expected)
            storage.OpenFile(path).Dispose();
        else
            Assert.Throws<ArgumentOutOfRangeException>(() => storage.OpenFile(path));
    }

    [Fact]
    public void A_File_Is_Not_Read_By_Its_Short_Name()
    {
        Assert.SkipUnless(OperatingSystem.IsWindows(), "Only Windows has short names.");

        var root = System.IO.Directory.CreateTempSubdirectory("upload-").FullName;
        try
        {
            var storage = new DiskUploadStorage(new() { RootPath = root, RootUrl = "/upload/" });
            System.IO.File.WriteAllText(System.IO.Path.Combine(root, "00000001_abcdefgh.txt"), "x");
            System.IO.File.WriteAllText(System.IO.Path.Combine(root, "own~1.txt"), "x");

            foreach (var folder in new[] { "X~2", "Customer/ACME~1" })
            {
                System.IO.Directory.CreateDirectory(System.IO.Path.Combine(root, folder));
                System.IO.File.WriteAllText(System.IO.Path.Combine(root, folder, "a.txt"), "y");
                Assert.True(storage.FileExists(folder + "/a.txt"));
                using var stream = storage.OpenFile(folder + "/a.txt");
                Assert.Equal('y', stream.ReadByte());
            }

            System.IO.Directory.CreateDirectory(System.IO.Path.Combine(root, "A long folder name"));
            System.IO.File.WriteAllText(System.IO.Path.Combine(root, "A long folder name", "a.txt"), "z");
            Assert.False(storage.FileExists("ALONGF~1/a.txt"));

            Assert.True(storage.FileExists("00000001_abcdefgh.txt"));
            Assert.True(storage.FileExists("own~1.txt"));

            // the volume may not have short names, so the file may not exist with it at all
            Assert.False(storage.FileExists("000000~1.TXT"));
            Assert.Throws<ArgumentOutOfRangeException>(() => storage.OpenFile("000000~1.TXT"));
            Assert.Throws<ArgumentOutOfRangeException>(() => storage.OpenFile("FOLDER~1/a.txt"));
        }
        finally
        {
            System.IO.Directory.Delete(root, recursive: true);
        }
    }
}
