using System.IO;

namespace Serenity.Localization;

public sealed class UserTextsFileTests : IDisposable
{
    private readonly string root = Path.Combine(Path.GetTempPath(), "user-texts-" + Guid.NewGuid().ToString("N"));
    private string FilePath => Path.Combine(root, "texts", "user.texts.de.json");

    public void Dispose()
    {
        if (Directory.Exists(root))
            Directory.Delete(root, recursive: true);
    }

    [Fact]
    public void A_File_That_Is_Not_There_Has_No_Texts()
    {
        Assert.Empty(UserTextsFile.Read(FilePath));
        Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
        File.WriteAllText(FilePath, "");
        Assert.Empty(UserTextsFile.Read(FilePath));
    }

    [Fact]
    public void Update_Changes_And_Removes_Texts_And_Keeps_The_Others()
    {
        UserTextsFile.Write(FilePath, new Dictionary<string, string> { ["B"] = "b", ["A"] = "a", ["C"] = "c", ["Empty"] = "" });
        UserTextsFile.Update(FilePath, new Dictionary<string, string?> { ["B"] = "b2", ["C"] = null, ["D"] = "d" });

        Assert.Equal(new Dictionary<string, string> { ["A"] = "a", ["B"] = "b2", ["D"] = "d" }, UserTextsFile.Read(FilePath));
        Assert.Single(Directory.GetFiles(Path.GetDirectoryName(FilePath)!));
    }

    [Fact]
    public async Task Updates_At_The_Same_Time_Are_All_Kept_And_A_Reader_Never_Sees_A_Part_Of_The_File()
    {
        UserTextsFile.Write(FilePath, new Dictionary<string, string> { ["A"] = new string('a', 100_000) });
        var updates = Task.WhenAll(Enumerable.Range(0, 30).Select(i => Task.Run(() =>
            UserTextsFile.Update(FilePath, new Dictionary<string, string?> { ["K" + i] = "v" }))));
        while (!updates.IsCompleted)
        {
            string text;
            try
            {
                text = File.ReadAllText(FilePath);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                // Windows, while the file is replaced
                continue;
            }
            Assert.EndsWith("}", text.TrimEnd());
            await Task.Delay(1, TestContext.Current.CancellationToken);
        }
        await updates;
        Assert.Equal(31, UserTextsFile.Read(FilePath).Count);
    }
}
