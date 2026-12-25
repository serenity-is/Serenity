using Microsoft.Extensions.Logging.Abstractions;
using System.IO;

namespace Serenity.Web;

public class TemporaryUploadOwnerTests
{
    private readonly MockUploadStorage storage = new();
    private string? username = "nancy";

    // one who is not signed in has a user without a name in a request, not null
    private sealed class RequestUserAccessor(string? username) : IUserAccessor
    {
        public ClaimsPrincipal? User => username is null ? new ClaimsPrincipal(new ClaimsIdentity()) :
            new MockUserAccessor(() => username).User;
    }

    private sealed class CurrentUserAccessor(TemporaryUploadOwnerTests test) : IUserAccessor
    {
        public ClaimsPrincipal? User => test.Users().User;
    }

    private RequestUserAccessor Users() => new(username);

    private DefaultUploadProcessor CreateProcessor(UploadSettings? settings = null, bool request = true)
    {
        var images = new MockImageProcessor();
        return new(images, storage, new DefaultUploadValidator(images, NullTextLocalizer.Instance), NullLogger<DefaultUploadProcessor>.Instance,
            uploadSettings: settings, userAccessor: request ? new CurrentUserAccessor(this) : null);
    }

    private static string Upload(DefaultUploadProcessor processor, string name = "a.txt", int size = 1) =>
        processor.Process(new MemoryStream(new byte[size]), name, new UploadOptions { AllowNonImage = true }).TemporaryFile!;

    private bool CanRead(string file) =>
        new DefaultUploadFileResponder(storage, Users()).Read(file, new HeaderDictionary()) is not NotFoundResult;

    [Fact]
    public void Only_The_User_Who_Uploads_A_File_Can_Use_It()
    {
        var processor = CreateProcessor();
        var file = Upload(processor);
        void save(DefaultUploadProcessor processor) =>
            processor.Process(storage.OpenFile(file), file, new UploadOptions { AllowNonImage = true });

        Assert.True(CanRead(file));
        save(processor);

        foreach (var other in new[] { "andrew", null })
        {
            username = other;
            Assert.False(CanRead(file));
            // however the folder is written
            Assert.False(storage.CanUseTemporaryFile(file.Replace("temporary/", "temporary\\"), Users().User));
            Assert.Equal("AccessDenied", Assert.Throws<ValidationError>(() => save(processor)).ErrorCode);
        }

        // e.g. a background job
        save(CreateProcessor(request: false));
        Assert.True(storage.FileExists(file));
    }

    [Fact]
    public void Any_User_Can_Use_A_File_That_Is_Uploaded_Without_Signing_In()
    {
        username = null;
        var file = Upload(CreateProcessor());
        username = "nancy";
        Assert.True(CanRead(file));
    }

    [Fact]
    public void A_Thumbnail_Is_For_The_User_Of_Its_Image()
    {
        storage.WriteFile("temporary/a.png", new MemoryStream([1]), OverwriteOption.Disallowed);
        storage.WriteFile("temporary/a_t.jpg", new MemoryStream([1]), OverwriteOption.Disallowed);
        storage.SetFileMetadata("temporary/a_t.jpg", new Dictionary<string, string> { [FileMetadataKeys.IsThumbnail] = "true",
            [FileMetadataKeys.PrimaryFileExtension] = ".png" }, overwriteAll: true);
        storage.SetTemporaryOwner("temporary/a.png", Users().User);

        Assert.True(CanRead("temporary/a_t.jpg"));
        username = "andrew";
        Assert.False(CanRead("temporary/a_t.jpg"));
    }

    [Fact]
    public void The_Owner_Is_Not_Kept_Once_The_File_Is_Saved()
    {
        var file = Upload(CreateProcessor());
        Assert.True(storage.GetFileMetadata(file).ContainsKey(FileMetadataKeys.TemporaryOwner));

        var path = storage.CopyTemporaryFile(new() { TemporaryFile = file, EntityId = 1, OriginalName = "a.txt", Format = "Docs/{1:00000}" }).Path!;
        Assert.False(storage.GetFileMetadata(path).ContainsKey(FileMetadataKeys.TemporaryOwner));
        Assert.Equal("a.txt", storage.GetOriginalName(path));
        username = "andrew";
        Assert.True(CanRead(path));
    }

    [Fact]
    public void A_User_Over_The_Limit_Only_Loses_Their_Own_Oldest_Files()
    {
        var processor = CreateProcessor(new() { MaxTemporaryFilesPerUser = 3 });
        username = "andrew";
        var other = Upload(processor);
        username = "nancy";
        var files = Enumerable.Range(0, 5).Select(_ => Upload(processor)).ToList();

        Assert.Equal([false, false, true, true, true], files.Select(storage.FileExists));
        Assert.True(storage.FileExists(other));

        // the ones that are saved don't count
        storage.DeleteFile(files[3]);
        storage.DeleteFile(files[4]);
        Upload(processor);
        Upload(processor);
        Assert.True(storage.FileExists(files[2]));
    }

    [Fact]
    public void The_Total_Size_Of_The_Files_Of_A_User_Is_Limited_But_The_Last_One_Is_Kept()
    {
        var processor = CreateProcessor(new() { MaxTemporaryMegabytesPerUser = 1 });
        var first = Upload(processor, size: 700_000);
        var second = Upload(processor, size: 700_000);
        Assert.False(storage.FileExists(first));
        Assert.True(storage.FileExists(second));

        var large = Upload(processor, size: 2_000_000);
        Assert.False(storage.FileExists(second));
        Assert.True(storage.FileExists(large));
    }

    [Fact]
    public void Zero_Turns_The_Limits_Off()
    {
        var processor = CreateProcessor(new() { MaxTemporaryFilesPerUser = 0, MaxTemporaryMegabytesPerUser = 0 });
        var files = Enumerable.Range(0, 1100).Select(_ => Upload(processor)).ToList();
        Assert.True(files.TrueForAll(storage.FileExists));
    }

    [Fact]
    public void The_Saved_Files_Do_Not_Count_For_The_Total_Size()
    {
        var processor = CreateProcessor(new() { MaxTemporaryMegabytesPerUser = 1 });
        var kept = Upload(processor, size: 100_000);
        storage.DeleteFile(Upload(processor, size: 800_000));

        Upload(processor, size: 300_000);
        Assert.True(storage.FileExists(kept));
    }

    [Fact]
    public void Files_That_Are_Written_In_Another_Way_Can_Be_Counted_Too()
    {
        ITemporaryUploadLimiter limiter = new TemporaryUploadLimiter(storage,
            new UploadSettings { MaxTemporaryFilesPerUser = 1 });
        string write(string name)
        {
            var file = storage.WriteFile("temporary/" + name, new MemoryStream([1]), OverwriteOption.Disallowed);
            limiter.Add(Users().User, file, 1);
            return file;
        }

        var first = write("1.txt");
        var second = write("2.txt");
        Assert.False(storage.FileExists(first));
        Assert.True(storage.FileExists(second));

        // nobody is known for these
        username = null;
        write("3.txt");
        write("4.txt");
        Assert.True(storage.FileExists("temporary/3.txt"));
    }

    [Fact]
    public void The_Saved_Files_Do_Not_Count_For_The_Number()
    {
        var processor = CreateProcessor(new() { MaxTemporaryFilesPerUser = 10 });
        var files = Enumerable.Range(0, 11).Select(_ => Upload(processor)).ToList();
        Assert.False(storage.FileExists(files[0]));

        storage.DeleteFile(files[10]);
        Upload(processor);
        Assert.True(storage.FileExists(files[1]));
        Upload(processor);
        Assert.False(storage.FileExists(files[1]));
    }
}
