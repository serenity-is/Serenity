using System.IO;
using Serenity.IO;

namespace Serenity.Web;

public class PhysicalDiskUploadFileSystemTests
{
    [Fact]
    public void Methods_Delegate_To_TemporaryFileHelper()
    {
        var fs = new PhysicalDiskUploadFileSystem();
        var dir = Path.Combine(Path.GetTempPath(), "serenity-phys-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try
        {
            var file = Path.Combine(dir, "a.txt");
            File.WriteAllText(file, "x");

            fs.TryDeleteMarkedFiles(dir);

            var check = Path.Combine(dir, TemporaryFileHelper.DefaultTemporaryCheckFile);
            File.WriteAllText(check, "");
            fs.PurgeDirectory(dir, TimeSpan.Zero, -1, null);
            fs.PurgeDirectory(dir);

            fs.TryDeleteOrMark(file);
            fs.Delete(file, DeleteType.TryDelete);
            fs.Delete(file, DeleteType.Delete);
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }

    [Fact]
    public void TryDeleteMarkedFiles_Ignores_Missing_Directory()
    {
        var fs = new PhysicalDiskUploadFileSystem();
        fs.TryDeleteMarkedFiles(Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N")));
    }

    [Fact]
    public void PurgeDirectory_Keeps_New_Files_Unless_A_Count_Is_Given()
    {
        var root = System.IO.Directory.CreateTempSubdirectory("purge-").FullName;
        try
        {
            System.IO.File.WriteAllText(System.IO.Path.Combine(root, ".temporary"), "");
            for (var i = 0; i < 1005; i++)
                System.IO.File.WriteAllBytes(System.IO.Path.Combine(root, i + ".txt"), []);

            var fileSystem = new PhysicalDiskUploadFileSystem();
            fileSystem.PurgeDirectory(root);
            Assert.Equal(1006, System.IO.Directory.GetFiles(root).Length);

            fileSystem.PurgeDirectory(root, maxFilesInDirectory: 1000);
            Assert.InRange(System.IO.Directory.GetFiles(root).Length, 1000, 1001);
        }
        finally
        {
            System.IO.Directory.Delete(root, recursive: true);
        }
    }
}
