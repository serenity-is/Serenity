using System.Collections;
using System.Data;
using System.IO;

namespace Serenity.Services;

public class FileUploadBehaviorSaveTests : IDisposable
{
    [TableName("Docs"), ReadPermission("*"), ModifyPermission("*")]
    public class DocRow : Row<DocRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [ImageUploadEditor(OriginalNameProperty = nameof(PhotoName), ScaleWidth = 100, ScaleHeight = 100, CopyToHistory = true)]
        public string? Photo { get => fields.Photo[this]; set => fields.Photo[this] = value; }

        public string? PhotoName { get => fields.PhotoName[this]; set => fields.PhotoName[this] = value; }

        [MultipleImageUploadEditor(ScaleWidth = 100, ScaleHeight = 100)]
        public string? Photos { get => fields.Photos[this]; set => fields.Photos[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public required Int32Field Id;
            public required StringField Photo;
            public required StringField PhotoName;
            public required StringField Photos;
        }
    }

    private sealed class SaveHandler(IRequestContext context)
        : SaveRequestHandler<DocRow, SaveRequest<DocRow>, SaveResponse>(context)
    {
        public Action<DocRow>? BeforeSaving { get; set; }

        protected override void BeforeSave()
        {
            base.BeforeSave();
            BeforeSaving?.Invoke(Row);
        }
    }

    /// <summary>The size of an image is its first byte.</summary>
    private sealed class FakeImageProcessor : IImageProcessor
    {
        public (int width, int height) GetImageSize(object image) => ((int)image, (int)image);

        public object? Load(Stream source, out ImageFormatInfo? formatInfo)
        {
            formatInfo = new() { MimeType = "image/png", FileExtensions = [".png"] };
            return source.ReadByte();
        }

        public object Scale(object image, int width, int height, ImageScaleMode mode, string? backgroundColor, bool inplace) => width;

        public void Save(object image, Stream target, string mimeType, ImageEncoderParams encoderParams) => target.WriteByte((byte)(int)image);
    }

    private sealed class BehaviorProvider(IUploadStorage storage, IUploadProcessor processor) : IBehaviorProvider
    {
        public IEnumerable Resolve(Type handlerType, Type rowType, Type behaviorType)
        {
            foreach (var field in new Field[] { DocRow.Fields.Photo, DocRow.Fields.Photos })
            {
                var behavior = new FileUploadBehavior(storage, processor) { Target = field };
                if (behaviorType.IsInstanceOfType(behavior) && behavior.ActivateFor(new DocRow()))
                    yield return behavior;
            }
        }
    }

    private readonly MemoryDbInstance db = new();
    private readonly MockUploadStorage storage = new();
    private readonly DefaultUploadProcessor processor;
    private readonly IRequestContext context;

    public FileUploadBehaviorSaveTests()
    {
        var imageProcessor = new FakeImageProcessor();
        processor = new DefaultUploadProcessor(imageProcessor, storage, new DefaultUploadValidator(imageProcessor, NullTextLocalizer.Instance));
        context = new NullRequestContext(new BehaviorProvider(storage, processor)).WithPermissions(_ => true);

        using var connection = Open();
        connection.Execute("create table Docs(Id integer primary key autoincrement, Photo text, PhotoName text, Photos text)");
    }

    public void Dispose()
    {
        db.Dispose();
        GC.SuppressFinalize(this);
    }

    private WrappedConnection Open()
    {
        var connection = new WrappedConnection(new Microsoft.Data.Sqlite.SqliteConnection(db.ConnectionString), SqliteDialect.Instance);
        connection.Open();
        return connection;
    }

    private string Upload(string name, byte size) =>
        processor.Process(new MemoryStream([size]), name, new UploadOptions()).TemporaryFile!;

    private DocRow Save(DocRow row, Action<DocRow>? beforeSaving = null, bool commit = true)
    {
        using var connection = Open();
        using var uow = new UnitOfWork(connection);
        var handler = new SaveHandler(context) { BeforeSaving = beforeSaving };
        var request = new SaveRequest<DocRow> { Entity = row, EntityId = row.Id };
        var id = (row.Id is null ? handler.Create(uow, request) : handler.Update(uow, request)).EntityId;
        if (!commit)
            return row;

        uow.Commit();
        return connection.ById<DocRow>(Convert.ToInt32(id));
    }

    private string[] HistoryFiles() => !storage.MockFileSystem.DirectoryExists("/history") ? [] :
        [.. storage.GetFiles("history", "*").Where(x => !x.EndsWith(".meta"))];

    [Fact]
    public void The_Name_Has_The_Extension_Of_The_Saved_Image()
    {
        var row = Save(new DocRow { Photo = Upload("photo.png", 200) });
        Assert.EndsWith(".jpg", row.Photo);
        Assert.Equal("photo.jpg", row.PhotoName);

        row = Save(new DocRow { Id = row.Id, Photo = Upload("small.png", 50) });
        Assert.EndsWith(".png", row.Photo);
        Assert.Equal("small.png", row.PhotoName);

        row = Save(new DocRow { Id = row.Id, Photo = Upload("other.png", 150) });
        Assert.EndsWith(".jpg", row.Photo);
        Assert.Equal("other.jpg", row.PhotoName);
    }

    [Fact]
    public void A_Name_That_The_Handler_Sets_Is_Kept()
    {
        var row = Save(new DocRow { Photo = Upload("photo.png", 200) }, x => x.PhotoName = "own name");
        Assert.Equal("own name", row.PhotoName);
    }

    [Fact]
    public void The_Names_In_A_List_Have_The_Extension_Of_The_Saved_Images()
    {
        var row = Save(new DocRow
        {
            Photos = JSON.Stringify(new UploadedFile[]
            {
                new() { Filename = Upload("large.png", 200), OriginalName = "large.png" },
                new() { Filename = Upload("small.png", 50), OriginalName = "small.png" },
                new() { Filename = Upload("titled.png", 200), OriginalName = "Own title" }
            })
        });

        var files = JSON.Parse<UploadedFile[]>(row.Photos!)!;
        Assert.Equal([".jpg", ".png", ".jpg"], files.Select(x => Path.GetExtension(x.Filename)));
        Assert.Equal(["large.jpg", "small.png", "Own title"], files.Select(x => x.OriginalName));
    }

    [Fact]
    public void The_Copy_In_The_History_Is_Deleted_When_The_Transaction_Is_Rolled_Back()
    {
        var row = Save(new DocRow { Photo = Upload("photo.png", 50) });

        Save(new DocRow { Id = row.Id, Photo = Upload("second.png", 50) }, commit: false);
        Assert.Empty(HistoryFiles());
        Assert.True(storage.FileExists(row.Photo!));

        Save(new DocRow { Id = row.Id, Photo = Upload("third.png", 50) });
        Assert.Single(HistoryFiles());
        Assert.False(storage.FileExists(row.Photo!));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void The_Temporary_Files_Of_A_Scaled_Image_Are_Deleted_By_The_Save(bool commit)
    {
        var uploaded = Upload("photo.png", 200);
        storage.SetFileMetadata(uploaded, new Dictionary<string, string> { [FileMetadataKeys.TemporaryOwner] = "5" }, overwriteAll: false);
        Save(new DocRow { Photo = uploaded }, commit: commit);

        // both are kept when the save fails, so that it can be saved again
        Assert.Equal(!commit, storage.FileExists(uploaded));
        Assert.Equal(!commit, storage.FileExists(Path.ChangeExtension(uploaded, ".jpg")));
        if (!commit)
        {
            Save(new DocRow { Photo = uploaded }, commit: true);
            Assert.False(storage.FileExists(uploaded));
        }
    }

    [Fact]
    public void An_Image_With_An_Uppercase_Extension_Can_Be_Saved_Again_After_A_Save_That_Fails()
    {
        var uploaded = Upload("photo.JPG", 200);
        Save(new DocRow { Photo = uploaded }, commit: false);
        Assert.True(storage.FileExists(uploaded));
        Save(new DocRow { Photo = uploaded }, commit: true);
    }

    [Fact]
    public void A_Scaled_Temporary_Image_Has_The_Owner_Of_The_Uploaded_One()
    {
        var uploaded = Upload("photo.png", 200);
        storage.SetFileMetadata(uploaded, new Dictionary<string, string> { [FileMetadataKeys.TemporaryOwner] = "5" }, overwriteAll: false);

        var scaled = processor.Process(storage.OpenFile(uploaded), uploaded, new UploadOptions { ScaleWidth = 100, ScaleHeight = 100 }).TemporaryFile!;
        Assert.EndsWith(".jpg", scaled);
        Assert.Equal("5", storage.GetFileMetadata(scaled)[FileMetadataKeys.TemporaryOwner]);
    }
}
