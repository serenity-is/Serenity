using SkiaSharp;
using System.IO;

namespace Serenity.Web;

public class SkiaSharpImageProcessorTests
{
    private static MemoryStream Png(int width, int height)
    {
        using var bitmap = new SKBitmap(width, height);
        using var data = bitmap.Encode(SKEncodedImageFormat.Png, 100);
        return new MemoryStream(data.ToArray());
    }

    [Fact]
    public void Load_Rejects_An_Image_With_More_Pixels_Than_The_Limit()
    {
        var processor = new SkiaSharpImageProcessor { MaxPixels = 399 };
        var exception = Assert.Throws<ArgumentException>(() => processor.Load(Png(20, 20), out _));
        Assert.Contains("20 x 20 pixels", exception.Message);
    }

    [Fact]
    public void Load_Loads_An_Image_Within_The_Limit()
    {
        var processor = new SkiaSharpImageProcessor { MaxPixels = 400 };
        using var image = Assert.IsType<SKBitmap>(processor.Load(Png(20, 20), out var format));
        Assert.Equal((20, 20), processor.GetImageSize(image));
        Assert.Equal("image/png", format?.MimeType);
    }

    /// <remarks>
    /// The pixels of a mutable bitmap are copied when it is scaled, which takes the memory of the image twice.
    /// </remarks>
    [Fact]
    public void Load_Returns_An_Image_Whose_Pixels_Are_Not_Copied()
    {
        var processor = new SkiaSharpImageProcessor();
        using var image = Assert.IsType<SKBitmap>(processor.Load(Png(20, 20), out _));
        Assert.True(image.IsImmutable);

        using var saved = new MemoryStream();
        processor.Save(image, saved, "image/jpeg", new ImageEncoderParams());
        Assert.NotEqual(0, saved.Length);
    }

    [Fact]
    public void The_Default_Limit_Allows_The_Photos_Of_Phones()
    {
        Assert.InRange(new SkiaSharpImageProcessor().MaxPixels, 8160L * 6144, 100_000_000);
    }

    [Fact]
    public void ImageChecker_Reports_A_Too_Large_Image_As_Invalid()
    {
        var result = new ImageChecker().CheckStream(Png(20, 20), new SkiaSharpImageProcessor { MaxPixels = 399 },
            returnImage: true, out var image, out _);
        Assert.Equal(ImageCheckResult.InvalidImage, result);
        Assert.Null(image);
    }

    private static (int width, int height) ScaledSize(SkiaSharpImageProcessor processor, int sourceWidth, int sourceHeight, int width, int height)
    {
        using var source = Assert.IsType<SKBitmap>(processor.Load(Png(sourceWidth, sourceHeight), out _));
        using var scaled = Assert.IsType<SKBitmap>(processor.Scale(source, width, height, ImageScaleMode.PreserveRatioNoFill, null, inplace: false));
        return processor.GetImageSize(scaled);
    }

    /// <remarks>
    /// A very narrow image has a small file and few pixels, but gets very long when only one side is given.
    /// </remarks>
    [Theory]
    [InlineData(7000, 1, 0, 96)]
    [InlineData(1, 7000, 96, 0)]
    public void Scale_By_One_Side_Rejects_A_Too_Long_Result(int sourceWidth, int sourceHeight, int width, int height)
    {
        var exception = Assert.Throws<ArgumentException>(() =>
            ScaledSize(new SkiaSharpImageProcessor(), sourceWidth, sourceHeight, width, height));
        Assert.Contains("672000", exception.Message);
    }

    [Fact]
    public void Scale_By_One_Side_Rejects_A_Result_With_More_Pixels_Than_The_Limit()
    {
        var processor = new SkiaSharpImageProcessor { MaxPixels = 5000 };
        Assert.Equal((100, 50), ScaledSize(processor, 20, 10, 0, 50));
        Assert.Throws<ArgumentException>(() => ScaledSize(processor, 20, 10, 0, 51));
    }

    [Theory]
    [InlineData(400, 300, 0, 96, 128, 96)]
    [InlineData(400, 300, 96, 0, 96, 72)]
    [InlineData(400, 1, 96, 0, 96, 1)]
    [InlineData(1, 400, 0, 96, 1, 96)]
    [InlineData(400, 300, 96, 96, 96, 72)]
    public void Scale_Keeps_The_Ratio(int sourceWidth, int sourceHeight, int width, int height, int resultWidth, int resultHeight)
    {
        Assert.Equal((resultWidth, resultHeight), ScaledSize(new SkiaSharpImageProcessor(), sourceWidth, sourceHeight, width, height));
    }
}
