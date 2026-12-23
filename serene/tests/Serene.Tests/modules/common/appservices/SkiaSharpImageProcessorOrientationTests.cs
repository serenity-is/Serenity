using SkiaSharp;
using System.IO;

namespace Serenity.Web;

public class SkiaSharpImageProcessorOrientationTests
{
    private const int Block = 8;
    private static readonly SKColor[] Colors = [SKColors.Red, SKColors.Lime, SKColors.Blue, SKColors.White, SKColors.Black, SKColors.Yellow];

    /// <summary>
    /// Encodes an image of three columns and two rows of colored blocks, which are given as indexes of the colors.
    /// </summary>
    private static byte[] Encode(int[] blocks, int columns, SKEncodedImageFormat format)
    {
        using var bitmap = new SKBitmap(columns * Block, blocks.Length / columns * Block);
        using (var canvas = new SKCanvas(bitmap))
            for (var i = 0; i < blocks.Length; i++)
            {
                using var paint = new SKPaint { Color = Colors[blocks[i]] };
                canvas.DrawRect(i % columns * Block, i / columns * Block, Block, Block, paint);
            }

        using var data = bitmap.Encode(format, 100);
        return data.ToArray();
    }

    /// <summary>Adds an EXIF block with the orientation after the start marker of a JPEG file.</summary>
    private static byte[] WithOrientation(byte[] jpeg, byte orientation)
    {
        byte[] exif = [0xFF, 0xE1, 0, 34, .. "Exif"u8, 0, 0, .. "MM"u8, 0, 42, 0, 0, 0, 8, 0, 1,
            0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0];
        return [.. jpeg[..2], .. exif, .. jpeg[2..]];
    }

    private static int[] ReadBlocks(SKBitmap bitmap)
    {
        return [.. Enumerable.Range(0, bitmap.Height / Block * (bitmap.Width / Block)).Select(i =>
        {
            var columns = bitmap.Width / Block;
            var pixel = bitmap.GetPixel(i % columns * Block + Block / 2, i / columns * Block + Block / 2);
            return Array.FindIndex(Colors, x => Math.Abs(x.Red - pixel.Red) + Math.Abs(x.Green - pixel.Green) +
                Math.Abs(x.Blue - pixel.Blue) < 90);
        })];
    }

    // the pixels in the file for an image that is shown as 0 1 2 / 3 4 5
    [Theory]
    [InlineData(1, 3, new[] { 0, 1, 2, 3, 4, 5 })]
    [InlineData(2, 3, new[] { 2, 1, 0, 5, 4, 3 })]
    [InlineData(3, 3, new[] { 5, 4, 3, 2, 1, 0 })]
    [InlineData(4, 3, new[] { 3, 4, 5, 0, 1, 2 })]
    [InlineData(5, 2, new[] { 0, 3, 1, 4, 2, 5 })]
    [InlineData(6, 2, new[] { 2, 5, 1, 4, 0, 3 })]
    [InlineData(7, 2, new[] { 5, 2, 4, 1, 3, 0 })]
    [InlineData(8, 2, new[] { 3, 0, 4, 1, 5, 2 })]
    public void Load_Turns_The_Image_As_It_Is_Shown(byte orientation, int columns, int[] blocks)
    {
        var processor = new SkiaSharpImageProcessor();
        var file = WithOrientation(Encode(blocks, columns, SKEncodedImageFormat.Jpeg), orientation);

        using var image = Assert.IsType<SKBitmap>(processor.Load(new MemoryStream(file), out var format));

        Assert.Equal("image/jpeg", format?.MimeType);
        Assert.Equal((3 * Block, 2 * Block), processor.GetImageSize(image));
        Assert.Equal([0, 1, 2, 3, 4, 5], ReadBlocks(image));

        using var saved = new MemoryStream();
        processor.Save(image, saved, "image/jpeg", new ImageEncoderParams { Quality = 100 });
        using var reloaded = Assert.IsType<SKBitmap>(processor.Load(new MemoryStream(saved.ToArray()), out _));
        Assert.Equal([0, 1, 2, 3, 4, 5], ReadBlocks(reloaded));
    }

    [Theory]
    [InlineData(SKEncodedImageFormat.Png, "image/png")]
    [InlineData(SKEncodedImageFormat.Webp, "image/webp")]
    [InlineData(SKEncodedImageFormat.Jpeg, "image/jpeg")]
    public void Load_Keeps_An_Image_Without_An_Orientation(SKEncodedImageFormat encodedFormat, string mimeType)
    {
        var file = Encode([0, 1, 2, 3, 4, 5], 3, encodedFormat);

        using var image = Assert.IsType<SKBitmap>(new SkiaSharpImageProcessor().Load(new MemoryStream(file), out var format));

        Assert.Equal(mimeType, format?.MimeType);
        Assert.Equal([0, 1, 2, 3, 4, 5], ReadBlocks(image));
    }

    [Fact]
    public void Load_Turns_A_Grayscale_Image()
    {
        using var gray = new SKBitmap(new SKImageInfo(2 * Block, Block, SKColorType.Gray8, SKAlphaType.Opaque));
        gray.Erase(SKColors.White);
        using (var canvas = new SKCanvas(gray))
        using (var paint = new SKPaint { Color = SKColors.Black })
            canvas.DrawRect(0, 0, Block, Block, paint);
        using var data = gray.Encode(SKEncodedImageFormat.Jpeg, 100);

        using var image = Assert.IsType<SKBitmap>(new SkiaSharpImageProcessor()
            .Load(new MemoryStream(WithOrientation(data.ToArray(), 6)), out _));

        Assert.Equal((Block, 2 * Block), (image.Width, image.Height));
        Assert.True(image.GetPixel(Block / 2, Block / 2).Red < 30);
        Assert.True(image.GetPixel(Block / 2, Block + Block / 2).Red > 225);
    }
}
