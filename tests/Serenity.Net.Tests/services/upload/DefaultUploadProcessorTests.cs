using Microsoft.Extensions.Logging;
using System.IO;
using System.Threading;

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

    /// <summary>An image is a size like "20x10" here.</summary>
    private class TextImageProcessor : IImageProcessor
    {
        public (int width, int height) GetImageSize(object image) => ((int, int))image;

        public object Load(Stream source, out ImageFormatInfo formatInfo)
        {
            var size = new StreamReader(source).ReadToEnd().Split('x');
            formatInfo = new ImageFormatInfo { MimeType = "image/jpeg", FileExtensions = [".jpg"] };
            return (int.Parse(size[0]), int.Parse(size[1]));
        }

        public object Scale(object image, int width, int height, ImageScaleMode mode, string backgroundColor, bool inplace) => (width, height);

        public void Save(object image, Stream target, string mimeType, ImageEncoderParams encoderParams) { }
    }

    private static MemoryStream Content(string content) => new(Encoding.UTF8.GetBytes(content));

    private static DefaultUploadProcessor CreateProcessor(IImageProcessor images, IUploadStorage storage) =>
        new(images, storage, new DefaultUploadValidator(images, NullTextLocalizer.Instance));

    /// <remarks>
    /// The extension of the original name is also the one of the permanent file.
    /// </remarks>
    [Theory]
    [InlineData("my file.pdf", "my file.pdf", ".pdf", false)]
    [InlineData("my file.pdf ", "my file.pdf", ".pdf", false)]
    [InlineData("my file.pdf\u00A0", "my file.pdf", ".pdf", false)]
    // otherwise it would be kept as a picture that is not checked
    [InlineData("my file.jpg ", "my file.jpg", ".jpg", true)]
    public void Process_Trims_The_End_Of_The_Name_Of_A_New_File(string filename, string originalName, string extension, bool isImage)
    {
        var storage = new MockUploadStorage();
        var result = CreateProcessor(new TextImageProcessor(), storage).Process(Content("20x10"), filename, new UploadOptions { AllowNonImage = true });

        Assert.Equal(extension, Path.GetExtension(result.TemporaryFile));
        Assert.Equal(originalName, storage.GetOriginalName(result.TemporaryFile));
        Assert.Equal(isImage, result.IsImage);
    }

    /// <summary>Counts the images that are in memory.</summary>
    private class CountingImageProcessor : IImageProcessor
    {
        private int active;
        private int mostActive;

        public int MostActive => mostActive;
        public SemaphoreSlim Loaded { get; } = new(0);
        public Action OnLoad { get; set; }
        public Action OnScale { get; set; }

        private class Image(Action onDispose) : IDisposable
        {
            public void Dispose() => Interlocked.Exchange(ref onDispose, null)?.Invoke();
        }

        public (int width, int height) GetImageSize(object image) => (20, 10);

        public object Load(Stream source, out ImageFormatInfo formatInfo)
        {
            formatInfo = new ImageFormatInfo { MimeType = "image/jpeg", FileExtensions = [".jpg"] };
            InterlockedMax(ref mostActive, Interlocked.Increment(ref active));
            Loaded.Release();
            var image = new Image(() => Interlocked.Decrement(ref active));
            try
            {
                OnLoad?.Invoke();
                return image;
            }
            catch
            {
                image.Dispose();
                throw;
            }
        }

        public object Scale(object image, int width, int height, ImageScaleMode mode, string backgroundColor, bool inplace)
        {
            OnScale?.Invoke();
            return new Image(null);
        }

        public void Save(object image, Stream target, string mimeType, ImageEncoderParams encoderParams) { }

        private static void InterlockedMax(ref int target, int value)
        {
            int current;
            while ((current = Volatile.Read(ref target)) < value && Interlocked.CompareExchange(ref target, value, current) != current) ;
        }
    }

    private static DefaultUploadProcessor CreateProcessor(CountingImageProcessor images, int? maxParallelImages, TimeSpan? timeout = null)
    {
        var settings = new UploadSettings();
        if (maxParallelImages != null)
            settings.MaxParallelImages = maxParallelImages.Value;

        return new DefaultUploadProcessor(images, new MockUploadStorage(), new DefaultUploadValidator(images, NullTextLocalizer.Instance),
            uploadSettings: settings, localizer: NullTextLocalizer.Instance)
        {
            ImageSlotTimeout = timeout ?? TimeSpan.FromSeconds(60)
        };
    }

    private static ProcessedUploadInfo Upload(DefaultUploadProcessor processor, string filename = "a.jpg") =>
        processor.Process(Content("x"), filename, new UploadOptions { AllowNonImage = true, IgnoreExtensionMismatch = false, ThumbWidth = 5, ThumbHeight = 5 });

    private static Task<ProcessedUploadInfo> StartUpload(DefaultUploadProcessor processor) =>
        Task.Factory.StartNew(() => Upload(processor), TestContext.Current.CancellationToken,
            TaskCreationOptions.LongRunning, TaskScheduler.Default);

    [Theory]
    [InlineData(null, 4)]
    [InlineData(2, 2)]
    [InlineData(0, 1)]
    public async Task Process_Has_Only_A_Few_Images_In_Memory_At_Once(int? maxParallelImages, int expected)
    {
        using var go = new ManualResetEventSlim();
        var images = new CountingImageProcessor { OnLoad = () => go.Wait(TimeSpan.FromSeconds(60)) };
        var processor = CreateProcessor(images, maxParallelImages);

        var uploads = Enumerable.Range(0, 8).Select(_ => StartUpload(processor)).ToArray();
        for (var i = 0; i < expected; i++)
            Assert.True(await images.Loaded.WaitAsync(TimeSpan.FromSeconds(60), TestContext.Current.CancellationToken));
        Assert.False(await images.Loaded.WaitAsync(TimeSpan.FromMilliseconds(200), TestContext.Current.CancellationToken));

        // the others are not blocked by the images
        Assert.False(Upload(processor, "a.pdf").IsImage);

        go.Set();
        Assert.All(await Task.WhenAll(uploads), x => Assert.True(x.IsImage));
        Assert.Equal(expected, images.MostActive);
    }

    [Fact]
    public async Task Process_Tells_The_User_When_Too_Many_Images_Are_Processed()
    {
        using var go = new ManualResetEventSlim();
        var images = new CountingImageProcessor { OnLoad = () => go.Wait(TimeSpan.FromSeconds(60)) };
        var processor = CreateProcessor(images, maxParallelImages: 1, timeout: TimeSpan.FromMilliseconds(50));

        var upload = StartUpload(processor);
        Assert.True(await images.Loaded.WaitAsync(TimeSpan.FromSeconds(60), TestContext.Current.CancellationToken));

        for (var i = 0; i < 2; i++)
        {
            var exception = Assert.Throws<ValidationError>(() => Upload(processor));
            Assert.Equal(FileUploadTexts.TooManyImages.ToString(NullTextLocalizer.Instance), exception.Message);
        }

        go.Set();
        Assert.True((await upload).IsImage);
        // the refused ones have not given back a place that they didn't have
        Assert.Equal(1, images.MostActive);
        go.Reset();
        upload = StartUpload(processor);
        Assert.True(await images.Loaded.WaitAsync(TimeSpan.FromSeconds(60), TestContext.Current.CancellationToken));
        Assert.Throws<ValidationError>(() => Upload(processor));
        go.Set();
        await upload;
    }

    [Theory]
    [InlineData("a.jpg", true, false)]
    // the extension doesn't match the format
    [InlineData("a.png", false, false)]
    [InlineData("a.jpg", false, true)]
    public void Process_Takes_The_Next_Image_After_A_Failed_One(string filename, bool loadFails, bool scaleFails)
    {
        var images = new CountingImageProcessor();
        var processor = CreateProcessor(images, maxParallelImages: 1, timeout: TimeSpan.Zero);
        images.OnLoad = () => { if (loadFails) throw new InvalidOperationException("load"); };
        images.OnScale = () => { if (scaleFails) throw new InvalidOperationException("scale"); };

        Assert.ThrowsAny<Exception>(() => Upload(processor, filename));

        images.OnLoad = images.OnScale = null;
        Assert.True(Upload(processor).IsImage);
    }

    [Fact]
    public async Task Only_Some_Images_Wait_For_Their_Turn()
    {
        using var go = new ManualResetEventSlim();
        var images = new CountingImageProcessor { OnLoad = () => go.Wait(TimeSpan.FromSeconds(60)) };
        var processor = CreateProcessor(images, maxParallelImages: 1);

        // one is processed and 32 wait, so 7 are refused without waiting
        var uploads = Enumerable.Range(0, 40).Select(_ => StartUpload(processor)).ToList();
        for (var i = 0; i < 7; i++)
        {
            var refused = await Task.WhenAny(uploads).WaitAsync(TimeSpan.FromSeconds(30), TestContext.Current.CancellationToken);
            Assert.IsType<ValidationError>(refused.Exception?.InnerException);
            uploads.Remove(refused);
        }

        go.Set();
        Assert.All(await Task.WhenAll(uploads), x => Assert.True(x.IsImage));
        Assert.Equal(1, images.MostActive);
    }

    [Fact]
    public void Images_Wait_For_A_Few_Seconds()
    {
        Assert.Equal(TimeSpan.FromSeconds(5), new DefaultUploadProcessor(new TextImageProcessor(), new MockUploadStorage(),
            new DefaultUploadValidator(new TextImageProcessor(), NullTextLocalizer.Instance)).ImageSlotTimeout);
    }
}
