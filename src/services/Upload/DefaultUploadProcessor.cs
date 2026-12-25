using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Serenity.Web;

/// <summary>
/// Default implementation for <see cref="IUploadProcessor"/>.
/// </summary>
/// <remarks>
/// Initializes a new instance of the class.
/// </remarks>
/// <param name="imageProcessor">Image processor</param>
/// <param name="uploadStorage">Upload storage</param>
/// <param name="uploadValidator">Upload validator</param>
/// <param name="logger">Logger</param>
/// <param name="avScanner">Optional antivirus scanner</param>
/// <param name="uploadSettings">Upload settings, with the number of images that are processed at the same time</param>
/// <param name="localizer">Text localizer</param>
/// <param name="userAccessor">Gives the user who uploads the files, who is the only one that can use them until they are saved</param>
/// <param name="limiter">Limits the temporary files of each user</param>
/// <exception cref="ArgumentNullException"><paramref name="imageProcessor"/>, <paramref name="uploadStorage"/> or <paramref name="uploadValidator"/> is <c>null</c>.</exception>
public class DefaultUploadProcessor(IImageProcessor imageProcessor, IUploadStorage uploadStorage, IUploadValidator uploadValidator,
    ILogger<DefaultUploadProcessor>? logger = null,
    IUploadAVScanner? avScanner = null,
    IOptions<UploadSettings>? uploadSettings = null,
    ITextLocalizer? localizer = null,
    IUserAccessor? userAccessor = null,
    ITemporaryUploadLimiter? limiter = null) : IUploadProcessor
{
    private readonly IUserAccessor? userAccessor = userAccessor;
    private readonly ITemporaryUploadLimiter limiter = limiter ?? new TemporaryUploadLimiter(uploadStorage, uploadSettings);

    /// <summary>
    /// Gets the image processor.
    /// </summary>
    protected readonly IImageProcessor imageProcessor = imageProcessor ?? throw new ArgumentNullException(nameof(imageProcessor));

    /// <summary>
    /// Gets the upload storage.
    /// </summary>
    protected readonly IUploadStorage uploadStorage = uploadStorage ?? throw new ArgumentNullException(nameof(uploadStorage));

    /// <summary>
    /// Gets the upload validator.
    /// </summary>
    protected readonly IUploadValidator uploadValidator = uploadValidator ?? throw new ArgumentNullException(nameof(uploadValidator));

    /// <summary>
    /// Gets the logger.
    /// </summary>
    protected readonly ILogger<DefaultUploadProcessor>? logger = logger;

    /// <summary>
    /// Gets the AV scanner.
    /// </summary>
    protected readonly IUploadAVScanner? avScanner = avScanner;

    private readonly ITextLocalizer? localizer = localizer;
    private const int MaxWaitingImages = 32;
    private int waitingImages;
    private readonly SemaphoreSlim imageSlots = new(Math.Max(1, (uploadSettings?.Value ?? new UploadSettings()).MaxParallelImages));

    internal TimeSpan ImageSlotTimeout { get; set; } = TimeSpan.FromSeconds(5);

    /// <inheritdoc/>
    public virtual ProcessedUploadInfo Process(System.IO.Stream stream, string filename, IUploadOptions options)
    {
        ArgumentNullException.ThrowIfNull(stream);
        ArgumentNullException.ThrowIfNull(filename);
        ArgumentNullException.ThrowIfNull(options);
        
        filename = filename.TrimEnd();
        UploadPathHelper.CheckFileNameSecurity(filename);

        bool isExistingTemporary = UploadPathHelper.IsTemporaryFile(filename) &&
            uploadStorage.FileExists(filename);

        if (isExistingTemporary)
            uploadStorage.ValidateTemporaryFile(filename, userAccessor?.User, localizer);
        else
            avScanner?.Scan(stream, filename);

        var result = new ProcessedUploadInfo
        {
            FileSize = stream.Length
        };

        var success = false;
        var hasImageSlot = false;
        try
        {
            try
            {
                uploadValidator.ValidateFile(options as IUploadFileConstraints ?? new UploadOptions(),
                    stream, filename, out bool isImageExtension);

                object? image = null;
                if (isImageExtension)
                {
                    // an image takes much more memory than its file, until its thumbnails are ready
                    hasImageSlot = WaitForImageSlot();
                    if (!hasImageSlot)
                        throw new ValidationError("TooManyImages", FileUploadTexts.TooManyImages.ToString(localizer));

                    uploadValidator.ValidateImage(options as IUploadImageConstraints ?? new UploadOptions(),
                        stream, filename, out image);
                }

                try
                {
                    if (!isExistingTemporary)
                    {
                        uploadStorage.PurgeTemporaryFiles();

                        var basePath = UploadPathHelper.TemporaryFilePrefix + Guid.NewGuid().ToString("N");
                        stream.Seek(0, System.IO.SeekOrigin.Begin);
                        result.TemporaryFile = uploadStorage.WriteFile(basePath + System.IO.Path.GetExtension(filename),
                            stream, OverwriteOption.Disallowed);
                        uploadStorage.SetOriginalName(result.TemporaryFile, System.IO.Path.GetFileName(filename));
                        uploadStorage.SetTemporaryOwner(result.TemporaryFile, userAccessor?.User);
                    }
                    else
                    {
                        result.TemporaryFile = filename;
                    }

                    result.IsImage = isImageExtension && image != null;
                    if (result.IsImage)
                    {
                        stream.Close();
                        (result.ImageWidth, result.ImageHeight) = imageProcessor.GetImageSize(image!);
                        var uploadedFile = result.TemporaryFile;
                        result.TemporaryFile = ProcessImage(image!, options as IUploadImageOptions ?? new UploadOptions(), result.TemporaryFile);
                        // the scaled image can be another file
                        if (result.TemporaryFile != uploadedFile)
                        {
                            if (!isExistingTemporary)
                                uploadStorage.SetTemporaryOwner(result.TemporaryFile, userAccessor?.User);
                            else if (uploadStorage.GetFileMetadata(uploadedFile)?.TryGetValue(FileMetadataKeys.TemporaryOwner, out var owner) == true)
                                uploadStorage.SetFileMetadata(result.TemporaryFile, new Dictionary<string, string>()
                                {
                                    [FileMetadataKeys.TemporaryOwner] = owner
                                }, overwriteAll: false);
                        }
                    }

                    if (!isExistingTemporary)
                        limiter.Add(userAccessor?.User, result.TemporaryFile, result.FileSize);
                    success = true;
                }
                finally
                {
                    (image as IDisposable)?.Dispose();
                }
            }
            catch (Exception ex) when (ex is not ValidationError)
            {
                logger?.LogError(ex, "Error occurred while processing upload!");
                throw;
            }
        }
        finally
        {
            if (hasImageSlot)
                imageSlots.Release();

            if (!success && !string.IsNullOrEmpty(result.TemporaryFile) && !isExistingTemporary)
                uploadStorage.DeleteFile(result.TemporaryFile);

            stream?.Dispose();
        }

        return result;
    }

    /// <summary>
    /// Waits for the turn of an image. The wait is short, and only for some images at a time, as each one holds a thread,
    /// and a transaction when the file is processed while a record is saved.
    /// </summary>
    private bool WaitForImageSlot()
    {
        if (imageSlots.Wait(0))
            return true;

        try
        {
            return Interlocked.Increment(ref waitingImages) <= MaxWaitingImages && imageSlots.Wait(ImageSlotTimeout);
        }
        finally
        {
            Interlocked.Decrement(ref waitingImages);
        }
    }

    /// <summary>
    /// Depending on the image upload options, scales image, creates default and
    /// additional thumbs and saves them to the upload storage files.
    /// </summary>
    /// <param name="image">Input image</param>
    /// <param name="options">Upload image options</param>
    /// <param name="imageFile">Image file path</param>
    /// <returns>Scaled image file path. It might be different then the passed file if scaling is performed.
    /// E.g. the uploaded file might be .png while the scaled image might be .jpg</returns>
    protected virtual string ProcessImage(object image, IUploadImageOptions options, string imageFile)
    {
        imageFile = ScaleMainImage(image, options, imageFile)?.Filename ?? imageFile;
        CreateDefaultThumb(image, options, imageFile);
        CreateAdditionalThumbs(image, options, imageFile);
        return imageFile;
    }

    /// <summary>
    /// Scales the temporary image with provided upload image options if required 
    /// based on the options and saves the result to the target upload storage file
    /// </summary>
    /// <param name="image">Image object</param>
    /// <param name="options">Image upload options</param>
    /// <param name="imageFile">Main image file</param>
    /// <returns>The resulting image file path</returns>
    /// <exception cref="ArgumentNullException">image or options is null</exception>
    protected virtual ScaleImageAsResult? ScaleMainImage(object image, IUploadImageOptions options, string imageFile)
    {
        ArgumentNullException.ThrowIfNull(image);
        ArgumentNullException.ThrowIfNull(options);
        ArgumentException.ThrowIfNullOrEmpty(imageFile);

        var (imageWidth, imageHeight) = imageProcessor.GetImageSize(image);
        var scaleSmaller = options.ScaleSmaller == true;

        ScaleImageAsResult? result = null;
        if ((options.ScaleWidth > 0 || options.ScaleHeight > 0) &&
            (options.ScaleWidth != imageWidth || options.ScaleHeight != imageHeight) &&
            ((options.ScaleWidth > 0 && (scaleSmaller || options.ScaleWidth < imageWidth)) ||
             (options.ScaleHeight > 0 && (scaleSmaller || options.ScaleHeight < imageHeight))))
        {
            var baseFile = System.IO.Path.ChangeExtension(imageFile, null);
            var originalName = uploadStorage.GetOriginalName(imageFile);
            result = ScaleImageAs(image, options.ScaleWidth, options.ScaleHeight, options.ScaleMode,
                options.ScaleBackColor, new ImageEncoderParams { Quality = options.ScaleQuality },
                baseFile + ".jpg", primaryFile: null); // main image itself, not a thumbnail

            imageWidth = result.Width;
            imageHeight = result.Height;

            if (!string.IsNullOrEmpty(originalName))
                uploadStorage.SetOriginalName(result.Filename, System.IO.Path.ChangeExtension(originalName, ".jpg"));
        }

        uploadStorage.SetFileMetadata(result?.Filename ?? imageFile, new Dictionary<string, string>()
        {
            [FileMetadataKeys.ImageSize] = imageWidth.ToInvariant() + "x" + imageHeight.ToInvariant(),
        }, overwriteAll: false);

        return result;
    }

    /// <summary>
    /// Creates the default thumbnail for image if the size is provided
    /// in the upload image options (ThumbWidth and ThumbHeight >= 0) and saves it to the target upload storage file
    /// </summary>
    /// <param name="image">Image</param>
    /// <param name="options">Upload image options</param>
    /// <param name="imageFile">Main image file</param>
    /// <exception cref="ArgumentNullException">image, options or temporaryFile is null</exception>
    public virtual ScaleImageAsResult? CreateDefaultThumb(object image, IUploadImageOptions options, string imageFile)
    {
        ArgumentNullException.ThrowIfNull(image);
        ArgumentNullException.ThrowIfNull(options);

        if ((options.ThumbWidth > 0 || options.ThumbHeight > 0) &&
            (options.ThumbWidth >= 0 && options.ThumbHeight >= 0))
        {
            var thumbFile = UploadPathHelper.GetThumbnailName(imageFile);
            var result = ScaleImageAs(image, options.ThumbWidth, options.ThumbHeight,
                options.ThumbMode, options.ThumbBackColor,
                new ImageEncoderParams { Quality = options.ThumbQuality },
                thumbFile, primaryFile: imageFile);

            uploadStorage.SetFileMetadata(imageFile, new Dictionary<string, string>()
            {
                [FileMetadataKeys.ThumbSize] = result.Width.ToInvariant() + "x" + result.Height.ToInvariant()
            }, overwriteAll: false);

            return result;
        }

        return null;
    }

    /// <summary>
    /// Creates additional thumbs if specified in the upload image options,
    /// and saves them to the target upload storage
    /// </summary>
    /// <param name="image">Image</param>
    /// <param name="options">Upload image options</param>
    /// <param name="imageFile">Main image file</param>
    /// <exception cref="ArgumentNullException">image, options or temporaryFile is null</exception>
    /// <exception cref="ArgumentOutOfRangeException">options.ThumbSizes contains invalid values</exception>
    protected virtual IEnumerable<ScaleImageAsResult> CreateAdditionalThumbs(object image,
        IUploadImageOptions options, string imageFile)
    {
        ArgumentNullException.ThrowIfNull(image);

        ArgumentNullException.ThrowIfNull(options);

        if (string.IsNullOrEmpty(imageFile))
            throw new ArgumentNullException(nameof(imageFile));

        var result = new List<ScaleImageAsResult>();
        var thumbSizes = options.ThumbSizes.TrimToNull();
        if (thumbSizes is null)
            return result;

        foreach (var sizeStr in thumbSizes.Replace(";", ",", StringComparison.Ordinal).Split([',']))
        {
            var dims = sizeStr.ToUpperInvariant().Split(['X']);
            if (dims.Length != 2 ||
                !int.TryParse(dims[0], out int w) ||
                !int.TryParse(dims[1], out int h) ||
                w < 0 ||
                h < 0 ||
                (w == 0 && h == 0))
                throw ArgumentExceptions.OutOfRange(options.ThumbSizes);

            var thumbFile = UploadPathHelper.GetThumbnailName(imageFile, w, h);

            result.Add(ScaleImageAs(image, w, h, options.ThumbMode, options.ThumbBackColor,
                new ImageEncoderParams { Quality = options.ThumbQuality },
                thumbFile, primaryFile: imageFile));
        }

        return result;
    }

    /// <summary>
    /// Scales an image and saves it to an upload storage file
    /// </summary>
    /// <param name="image">Source image</param>
    /// <param name="width">Target width</param>
    /// <param name="height">Target height</param>
    /// <param name="mode">Scale mode</param>
    /// <param name="backgroundColor">Pad color</param>
    /// <param name="encoderParams">Encoder parameters for target image</param>
    /// <param name="targetFile">Path</param>
    /// <param name="primaryFile">Primary file which this is a derivative of. Pass null if this is the main image itself, not a thumbnail.
    /// and not a thumbnail.</param>
    /// <exception cref="ArgumentNullException">One of inputs is null</exception>
    protected virtual ScaleImageAsResult ScaleImageAs(object image, int width, int height,
        ImageScaleMode mode, string? backgroundColor, ImageEncoderParams encoderParams, string targetFile, string? primaryFile)
    {
        var scaledImage = imageProcessor.Scale(image, width, height, mode, backgroundColor, inplace: false);
        try
        {
            var size = imageProcessor.GetImageSize(scaledImage);

            using var ms = new System.IO.MemoryStream();
            imageProcessor.Save(scaledImage, ms, "image/jpeg", encoderParams);
            ms.Seek(0, System.IO.SeekOrigin.Begin);
            var filename = uploadStorage.WriteFile(targetFile, ms, OverwriteOption.Overwrite);
            if (primaryFile != null)
            {
                uploadStorage.SetFileMetadata(filename, new Dictionary<string, string>()
                {
                    [FileMetadataKeys.IsThumbnail] = "true",
                    [FileMetadataKeys.PrimaryFileExtension] = System.IO.Path.GetExtension(primaryFile)
                }, overwriteAll: true);
            }
            return new ScaleImageAsResult
            {
                Filename = filename,
                Width = size.width,
                Height = size.height
            };
        }
        finally
        {
            (scaledImage as IDisposable)?.Dispose();
        }
    }

    /// <summary>
    /// Result for the scale image as operation
    /// </summary>
    public class ScaleImageAsResult
    {
        /// <summary>
        /// Resulting filename
        /// </summary>
        public required string Filename { get; set; }

        /// <summary>
        /// Resulting image height
        /// </summary>
        public int Height { get; set; }

        /// <summary>
        /// Resulting image width
        /// </summary>
        public int Width { get; set; }
    }
}
