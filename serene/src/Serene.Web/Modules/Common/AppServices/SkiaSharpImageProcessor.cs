using SkiaSharp;
using System.IO;

namespace Serenity.Web;

/// <summary>
/// An <see cref="IImageProcessor"/> implementation based on SkiaSharp.
/// </summary>
/// <remarks>
/// Register this in <c>Startup.cs</c> before calling <c>services.AddUploadStorage()</c>:
/// <code>services.AddSingleton&lt;IImageProcessor, SkiaSharpImageProcessor&gt;();</code>
/// </remarks>
public class SkiaSharpImageProcessor : IImageProcessor
{
    private static readonly SKSamplingOptions Sampling = new(SKFilterMode.Linear, SKMipmapMode.Linear);

    // a longer image can't be saved as a JPEG
    private const int MaxJpegSide = 65500;

    /// <summary>
    /// The largest image that is loaded, in pixels, 100 million by default. An image takes 4 bytes of memory per pixel
    /// when it is loaded, and some more while it is scaled, while its file can be very small. One that has to be turned
    /// takes it twice for a moment. See also <see cref="UploadSettings.MaxParallelImages"/>.
    /// </summary>
    public long MaxPixels { get; set; } = 100_000_000;

    /// <inheritdoc/>
    public (int width, int height) GetImageSize(object image)
    {
        ArgumentNullException.ThrowIfNull(image);

        return image switch
        {
            SKBitmap bitmap => (bitmap.Width, bitmap.Height),
            SKImage skImage => (skImage.Width, skImage.Height),
            _ => throw new ArgumentOutOfRangeException(nameof(image))
        };
    }

    /// <inheritdoc/>
    public object? Load(Stream source, out ImageFormatInfo? formatInfo)
    {
        ArgumentNullException.ThrowIfNull(source);

        formatInfo = null;

        using var data = SKData.Create(source);
        using var codec = SKCodec.Create(data)
            ?? throw new ArgumentException("Invalid or unsupported image format.", nameof(source));

        // the codec only reads the header, so the size is known before the memory for the pixels is taken
        if ((long)codec.Info.Width * codec.Info.Height > MaxPixels)
            throw new ArgumentException($"The image has {codec.Info.Width} x {codec.Info.Height} pixels, which is more than " +
                $"the limit of {MaxPixels} pixels.", nameof(source));

        var bitmap = SKBitmap.Decode(data)
            ?? throw new ArgumentException("Error loading image.", nameof(source));

        // phones save a photo as the sensor sees it, and only note how it has to be turned
        if (codec.EncodedOrigin != SKEncodedOrigin.TopLeft)
        {
            using var encoded = bitmap;
            bitmap = ApplyOrigin(encoded, codec.EncodedOrigin);
        }

        // SKImage.FromBitmap shares the pixels of an immutable bitmap, it would copy them all otherwise
        bitmap.SetImmutable();

        formatInfo = new ImageFormatInfo
        {
            MimeType = GetMimeType(codec.EncodedFormat),
            FileExtensions = GetFileExtensions(codec.EncodedFormat)
        };

        return bitmap;
    }

    /// <inheritdoc/>
    public object Scale(object image, int width, int height, ImageScaleMode mode, string? backgroundColor, bool inplace)
    {
        ArgumentNullException.ThrowIfNull(image);

        if (image is not SKBitmap source)
            throw new ArgumentOutOfRangeException(nameof(image));

        if (inplace)
            throw new NotSupportedException("Scaling images in place is not supported.");

        var sourceWidth = source.Width;
        var sourceHeight = source.Height;
        var padColor = ParseColor(backgroundColor);

        if (sourceWidth <= 0 || sourceHeight <= 0 || (width <= 0 && height <= 0))
            return GenerateEmptyBitmap(sourceWidth, sourceHeight, padColor);

        if (width == 0 || height == 0)
        {
            var scaledWidth = width == 0 ? sourceWidth * (height / (double)sourceHeight) : width;
            var scaledHeight = height == 0 ? sourceHeight * (width / (double)sourceWidth) : height;

            // a very narrow image, whose file is small, gets very long when only one side is given
            if (scaledWidth > MaxJpegSide || scaledHeight > MaxJpegSide || scaledWidth * scaledHeight > MaxPixels)
                throw new ArgumentException($"The scaled image would have {scaledWidth:0} x {scaledHeight:0} pixels.", nameof(image));

            width = Math.Max(1, (int)Math.Round(scaledWidth));
            height = Math.Max(1, (int)Math.Round(scaledHeight));
            mode = ImageScaleMode.StretchToFit;
        }

        return mode switch
        {
            ImageScaleMode.PreserveRatioNoFill => ScalePreserveRatioNoFill(source, width, height),
            ImageScaleMode.PreserveRatioWithFill => ScalePreserveRatioWithFill(source, width, height, padColor),
            ImageScaleMode.CropSourceImage => ScaleCropSourceImage(source, width, height),
            _ => ScaleTo(source, width, height)
        };
    }

    /// <inheritdoc/>
    public void Save(object image, Stream target, string mimeType, ImageEncoderParams encoderParams)
    {
        ArgumentNullException.ThrowIfNull(image);
        ArgumentNullException.ThrowIfNull(target);
        ArgumentNullException.ThrowIfNull(mimeType);

        if (image is not SKBitmap bitmap)
            throw new ArgumentOutOfRangeException(nameof(image));

        var format = mimeType switch
        {
            "image/jpeg" => SKEncodedImageFormat.Jpeg,
            "image/png" => SKEncodedImageFormat.Png,
            "image/gif" => SKEncodedImageFormat.Gif,
            "image/webp" => SKEncodedImageFormat.Webp,
            _ => throw new ArgumentOutOfRangeException(nameof(mimeType))
        };

        var quality = encoderParams?.Quality ?? 0;
        if (quality <= 0 || quality > 100)
            quality = 75;

        using var skImage = SKImage.FromBitmap(bitmap);
        using var data = skImage.Encode(format, quality)
            ?? throw new InvalidOperationException($"Cannot encode image as {mimeType}.");

        data.SaveTo(target);
    }

    /// <summary>
    /// Creates a bitmap whose pixels are in the order that the image is shown, as the ones that are saved have no origin.
    /// </summary>
    private static SKBitmap ApplyOrigin(SKBitmap source, SKEncodedOrigin origin)
    {
        float width = source.Width;
        float height = source.Height;

        // the values are scaleX, skewX, transX, skewY, scaleY, transY and the perspective
        var matrix = origin switch
        {
            SKEncodedOrigin.TopRight => new SKMatrix(-1, 0, width, 0, 1, 0, 0, 0, 1), // mirrored
            SKEncodedOrigin.BottomRight => new SKMatrix(-1, 0, width, 0, -1, height, 0, 0, 1), // upside down
            SKEncodedOrigin.BottomLeft => new SKMatrix(1, 0, 0, 0, -1, height, 0, 0, 1), // upside down and mirrored
            SKEncodedOrigin.LeftTop => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1), // turned left and mirrored
            SKEncodedOrigin.RightTop => new SKMatrix(0, -1, height, 1, 0, 0, 0, 0, 1), // turned left
            SKEncodedOrigin.RightBottom => new SKMatrix(0, -1, height, -1, 0, width, 0, 0, 1), // turned right and mirrored
            SKEncodedOrigin.LeftBottom => new SKMatrix(0, 1, 0, -1, 0, width, 0, 0, 1), // turned right
            _ => SKMatrix.Identity
        };

        var result = matrix.ScaleX == 0 ? new SKBitmap(source.Height, source.Width) : new SKBitmap(source.Width, source.Height);
        using var canvas = new SKCanvas(result);
        canvas.SetMatrix(matrix);

        source.SetImmutable(); // so that the image uses its pixels instead of a copy
        using var image = SKImage.FromBitmap(source);
        canvas.DrawImage(image, 0, 0, SKSamplingOptions.Default);
        return result;
    }

    private static SKBitmap ScaleTo(SKBitmap source, int width, int height)
    {
        var result = new SKBitmap(width, height);
        using var canvas = new SKCanvas(result);
        using var image = SKImage.FromBitmap(source);
        canvas.DrawImage(image, new SKRect(0, 0, width, height), Sampling, null);
        return result;
    }

    private static SKBitmap ScalePreserveRatioNoFill(SKBitmap source, int width, int height)
    {
        var ratio = Math.Min(width / (double)source.Width, height / (double)source.Height);
        var scaledWidth = Math.Max(1, (int)Math.Round(source.Width * ratio));
        var scaledHeight = Math.Max(1, (int)Math.Round(source.Height * ratio));
        return ScaleTo(source, scaledWidth, scaledHeight);
    }

    private static SKBitmap ScalePreserveRatioWithFill(SKBitmap source, int width, int height, SKColor padColor)
    {
        var ratio = Math.Min(width / (double)source.Width, height / (double)source.Height);
        var scaledWidth = Math.Max(1, (int)Math.Round(source.Width * ratio));
        var scaledHeight = Math.Max(1, (int)Math.Round(source.Height * ratio));

        var result = new SKBitmap(width, height);
        using var canvas = new SKCanvas(result);
        canvas.Clear(padColor);

        var left = (width - scaledWidth) / 2f;
        var top = (height - scaledHeight) / 2f;
        using var image = SKImage.FromBitmap(source);
        canvas.DrawImage(image, new SKRect(left, top, left + scaledWidth, top + scaledHeight), Sampling, null);
        return result;
    }

    private static SKBitmap ScaleCropSourceImage(SKBitmap source, int width, int height)
    {
        var ratio = Math.Max(width / (double)source.Width, height / (double)source.Height);
        var scaledWidth = source.Width * ratio;
        var scaledHeight = source.Height * ratio;

        var result = new SKBitmap(width, height);
        using var canvas = new SKCanvas(result);

        var left = (width - scaledWidth) / 2.0;
        var top = (height - scaledHeight) / 2.0;
        using var image = SKImage.FromBitmap(source);
        canvas.DrawImage(image, new SKRect((float)left, (float)top,
            (float)(left + scaledWidth), (float)(top + scaledHeight)), Sampling, null);
        return result;
    }

    private static SKBitmap GenerateEmptyBitmap(int width, int height, SKColor color)
    {
        var result = new SKBitmap(Math.Max(1, width), Math.Max(1, height));
        using var canvas = new SKCanvas(result);
        canvas.Clear(color);
        return result;
    }

    private static SKColor ParseColor(string? value)
    {
        if (string.IsNullOrEmpty(value))
            return SKColors.Black;

        return SKColor.TryParse(value, out var color) ? color : SKColors.Black;
    }

    private static string? GetMimeType(SKEncodedImageFormat format) => format switch
    {
        SKEncodedImageFormat.Jpeg => "image/jpeg",
        SKEncodedImageFormat.Png => "image/png",
        SKEncodedImageFormat.Gif => "image/gif",
        SKEncodedImageFormat.Webp => "image/webp",
        SKEncodedImageFormat.Bmp => "image/bmp",
        _ => null
    };

    private static IEnumerable<string>? GetFileExtensions(SKEncodedImageFormat format) => format switch
    {
        SKEncodedImageFormat.Jpeg => [".jpg", ".jpeg", ".jpe", ".jfif"],
        SKEncodedImageFormat.Png => [".png"],
        SKEncodedImageFormat.Gif => [".gif"],
        SKEncodedImageFormat.Webp => [".webp"],
        SKEncodedImageFormat.Bmp => [".bmp"],
        _ => null
    };
}
