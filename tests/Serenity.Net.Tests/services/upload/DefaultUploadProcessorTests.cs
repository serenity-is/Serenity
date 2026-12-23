using Microsoft.Extensions.Logging;
using System.IO;

namespace Serenity.Web;

public class DefaultUploadProcessorTests
{
    private sealed class Logger : RecordingLogger, ILogger<DefaultUploadProcessor>
    {
    }

    private sealed class FixedSizeImageProcessor : IImageProcessor
    {
        private sealed record Image(int Width, int Height);

        public (int width, int height) GetImageSize(object image) => (((Image)image).Width, ((Image)image).Height);

        public object? Load(Stream source, out ImageFormatInfo? formatInfo)
        {
            formatInfo = new() { MimeType = "image/png", FileExtensions = [".png"] };
            return new Image(800, 600);
        }

        public object Scale(object image, int width, int height, ImageScaleMode mode, string? backgroundColor, bool inplace) =>
            new Image(width, height);

        public void Save(object image, Stream target, string mimeType, ImageEncoderParams encoderParams) => target.WriteByte(1);
    }

    private static DefaultUploadProcessor CreateProcessor(IUploadStorage? storage = null, Logger? logger = null)
    {
        var imageProcessor = new FixedSizeImageProcessor();
        return new DefaultUploadProcessor(imageProcessor, storage ?? new MockUploadStorage(),
            new DefaultUploadValidator(imageProcessor, NullTextLocalizer.Instance), logger);
    }

    [Fact]
    public void The_Result_Has_The_Size_Of_The_Uploaded_Image()
    {
        var info = CreateProcessor().Process(new MemoryStream([1, 2, 3]), "a.png", new UploadOptions { ScaleWidth = 80, ScaleHeight = 60 });

        Assert.True(info.IsImage);
        Assert.Equal(800, info.ImageWidth);
        Assert.Equal(600, info.ImageHeight);
    }

    [Fact]
    public void A_Refused_File_Is_Not_Logged_As_An_Error()
    {
        var logger = new Logger();

        Assert.Throws<ValidationError>(() => CreateProcessor(logger: logger)
            .Process(new MemoryStream([1]), "a.exe", new UploadOptions { AllowNonImage = true }));

        Assert.Empty(logger.Entries);
    }

    private sealed class FailingStorage : RecordingUploadStorage, IUploadStorage
    {
        string IUploadStorage.WriteFile(string path, Stream source, OverwriteOption overwrite) => throw new IOException("disk full");
    }

    [Fact]
    public void Other_Errors_Are_Logged()
    {
        var logger = new Logger();

        Assert.Throws<IOException>(() => CreateProcessor(new FailingStorage(), logger)
            .Process(new MemoryStream([1]), "a.txt", new UploadOptions { AllowNonImage = true }));

        Assert.Equal(LogLevel.Error, Assert.Single(logger.Entries).Level);
    }

    [Fact]
    public void Temporary_Files_Are_Only_Purged_For_A_New_Upload()
    {
        var storage = new RecordingUploadStorage();
        storage.Files.Add("temporary/a.txt");
        var processor = CreateProcessor(storage);

        processor.Process(new MemoryStream([1]), "temporary/a.txt", new UploadOptions { AllowNonImage = true });
        Assert.DoesNotContain(storage.Calls, x => x.Method == "PurgeTemporaryFiles");

        processor.Process(new MemoryStream([1]), "b.txt", new UploadOptions { AllowNonImage = true });
        Assert.Single(storage.Calls, x => x.Method == "PurgeTemporaryFiles");
    }
}
