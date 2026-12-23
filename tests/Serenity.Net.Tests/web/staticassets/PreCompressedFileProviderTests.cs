using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Primitives;

namespace Serenity.Web;

public class PreCompressedFileProviderTests
{
    private static readonly DateTime OriginalTime = new(2026, 1, 1, 10, 0, 0);

    private static MockFileProvider CreateFiles(params (string path, DateTime time)[] files)
    {
        var provider = new MockFileProvider("/");
        foreach (var (path, time) in files)
        {
            provider.FileSystem.Directory.CreateDirectory(provider.FileSystem.Path.GetDirectoryName(path));
            provider.FileSystem.File.WriteAllText(path, path);
            provider.FileSystem.File.SetLastWriteTime(path, time);
        }
        return provider;
    }

    private static MockFileProvider CreateWithVariants()
    {
        return CreateFiles(
            ("/app.js", OriginalTime),
            ("/app.js.br", OriginalTime.AddMinutes(1)),
            ("/app.js.gz", OriginalTime.AddMinutes(1)));
    }

    private static (PreCompressedFileProvider provider, HttpContext context) CreateProvider(IFileProvider files,
        string acceptEncoding, PreCompressedFileProviderOptions options = null)
    {
        var context = new DefaultHttpContext();
        if (!string.IsNullOrEmpty(acceptEncoding))
            context.Request.Headers.AcceptEncoding = acceptEncoding;

        return (new PreCompressedFileProvider(files, new HttpContextAccessor { HttpContext = context }, options), context);
    }

    [Fact]
    public void Serves_Brotli_When_Client_Accepts_Br_And_Gzip()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "gzip, deflate, br");

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js.br", file.Name);
        Assert.Equal("br", context.Response.Headers.ContentEncoding.ToString());
    }

    [Fact]
    public void Serves_Brotli_When_Client_Accepts_Only_Br()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "br");

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js.br", file.Name);
        Assert.Equal("br", context.Response.Headers.ContentEncoding.ToString());
    }

    [Fact]
    public void Serves_Gzip_When_Client_Accepts_Only_Gzip()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "gzip");

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js.gz", file.Name);
        Assert.Equal("gzip", context.Response.Headers.ContentEncoding.ToString());
    }

    [Fact]
    public void Serves_Gzip_When_Brotli_Variant_Is_Missing()
    {
        var files = CreateFiles(
            ("/app.js", OriginalTime),
            ("/app.js.gz", OriginalTime.AddMinutes(1)));
        var (provider, context) = CreateProvider(files, "gzip, br");

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js.gz", file.Name);
        Assert.Equal("gzip", context.Response.Headers.ContentEncoding.ToString());
    }

    [Theory]
    [InlineData("")]
    [InlineData("identity")]
    public void Serves_Original_When_Client_Accepts_No_Supported_Encoding(string acceptEncoding)
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), acceptEncoding);

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js", file.Name);
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.ContentEncoding));
    }

    [Theory]
    [InlineData("gzip, br")]
    [InlineData("gzip")]
    [InlineData("")]
    public void Adds_Vary_Header_When_A_Compressed_Variant_Exists(string acceptEncoding)
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), acceptEncoding);

        provider.GetFileInfo("/app.js");

        Assert.Equal("Accept-Encoding", context.Response.Headers.Vary.ToString());
    }

    [Fact]
    public void Appends_Vary_Header_To_Existing_Value()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "gzip");
        context.Response.Headers.Vary = "Origin";

        provider.GetFileInfo("/app.js");

        Assert.Equal(["Origin", "Accept-Encoding"], context.Response.Headers.Vary.ToArray());
    }

    [Fact]
    public void Does_Not_Duplicate_Existing_Vary_Accept_Encoding()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "gzip");
        context.Response.Headers.Vary = "accept-encoding";

        provider.GetFileInfo("/app.js");

        Assert.Equal(["accept-encoding"], context.Response.Headers.Vary.ToArray());
    }

    [Fact]
    public void Ignores_Variants_Older_Than_Original()
    {
        var files = CreateFiles(
            ("/app.js", OriginalTime),
            ("/app.js.br", OriginalTime.AddMinutes(-1)),
            ("/app.js.gz", OriginalTime.AddMinutes(-1)));
        var (provider, context) = CreateProvider(files, "gzip, br");

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js", file.Name);
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.ContentEncoding));
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.Vary));
    }

    [Fact]
    public void Skips_Stale_Brotli_And_Serves_Up_To_Date_Gzip()
    {
        var files = CreateFiles(
            ("/app.js", OriginalTime),
            ("/app.js.br", OriginalTime.AddMinutes(-1)),
            ("/app.js.gz", OriginalTime.AddMinutes(1)));
        var (provider, context) = CreateProvider(files, "gzip, br");

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js.gz", file.Name);
        Assert.Equal("gzip", context.Response.Headers.ContentEncoding.ToString());
    }

    [Fact]
    public void Does_Not_Add_Headers_When_There_Are_No_Variants()
    {
        var files = CreateFiles(("/site.css", OriginalTime));
        var (provider, context) = CreateProvider(files, "gzip, br");

        var file = provider.GetFileInfo("/site.css");

        Assert.Equal("site.css", file.Name);
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.ContentEncoding));
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.Vary));
    }

    [Fact]
    public void Ignores_Extensions_Not_In_The_List()
    {
        var files = CreateFiles(
            ("/image.png", OriginalTime),
            ("/image.png.br", OriginalTime.AddMinutes(1)));
        var (provider, context) = CreateProvider(files, "br");

        var file = provider.GetFileInfo("/image.png");

        Assert.Equal("image.png", file.Name);
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.ContentEncoding));
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.Vary));
    }

    [Fact]
    public void Uses_Custom_Extensions_From_Options()
    {
        var files = CreateFiles(
            ("/image.png", OriginalTime),
            ("/image.png.br", OriginalTime.AddMinutes(1)));
        var (provider, context) = CreateProvider(files, "br", new()
        {
            Extensions = new(StringComparer.OrdinalIgnoreCase) { ".png" },
            Brotli = true
        });

        var file = provider.GetFileInfo("/image.png");

        Assert.Equal("image.png.br", file.Name);
        Assert.Equal("br", context.Response.Headers.ContentEncoding.ToString());
    }

    [Fact]
    public void Does_Not_Serve_Brotli_When_Disabled_In_Options()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "gzip, br", new()
        {
            Brotli = false,
            Gzip = true
        });

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js.gz", file.Name);
        Assert.Equal("gzip", context.Response.Headers.ContentEncoding.ToString());
    }

    [Fact]
    public void Serves_Original_When_Both_Encodings_Disabled_In_Options()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "gzip, br", new() { Brotli = false, Gzip = false });

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js", file.Name);
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.ContentEncoding));
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.Vary));
    }

    [Fact]
    public void Serves_Original_When_There_Is_No_HttpContext()
    {
        var provider = new PreCompressedFileProvider(CreateWithVariants(), new HttpContextAccessor());

        var file = provider.GetFileInfo("/app.js");

        Assert.Equal("app.js", file.Name);
    }

    [Fact]
    public void Returns_Non_Existing_File_For_Missing_Path()
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), "gzip, br");

        var file = provider.GetFileInfo("/missing.js");

        Assert.False(file.Exists);
        Assert.True(StringValues.IsNullOrEmpty(context.Response.Headers.Vary));
    }

    [Fact]
    public void GetDirectoryContents_Delegates_To_Inner_Provider()
    {
        // MockFileSystem can't enumerate the root itself, so use a sub folder
        var files = CreateFiles(
            ("/scripts/app.js", OriginalTime),
            ("/scripts/app.js.br", OriginalTime.AddMinutes(1)));
        var (provider, _) = CreateProvider(files, "br");

        var names = provider.GetDirectoryContents("/scripts").Select(x => x.Name).OrderBy(x => x).ToArray();

        Assert.Equal(["app.js", "app.js.br"], names);
    }

    [Theory]
    [InlineData("br;q=0, gzip", "app.js.gz")]
    [InlineData("br;q=0, gzip;q=0", "app.js")]
    [InlineData("gzip;q=0", "app.js")]
    [InlineData("br;q=0.1, gzip;q=1.0", "app.js.gz")]
    [InlineData("*", "app.js.br")]
    [InlineData("vibrant", "app.js")]
    public void Reads_The_Quality_Values_Of_Accept_Encoding(string acceptEncoding, string expected)
    {
        var (provider, context) = CreateProvider(CreateWithVariants(), acceptEncoding);

        Assert.Equal(expected, provider.GetFileInfo("/app.js").Name);
        Assert.Equal("Accept-Encoding", context.Response.Headers.Vary.ToString());
    }

    [Fact]
    public void Encodings_Are_Enabled_Unless_They_Are_Turned_Off_In_Options()
    {
        var (provider, _) = CreateProvider(CreateWithVariants(), "gzip, br", new() { Extensions = [".js"] });
        Assert.Equal("app.js.br", provider.GetFileInfo("/app.js").Name);

        (provider, _) = CreateProvider(CreateWithVariants(), "gzip, br", new() { Brotli = false });
        Assert.Equal("app.js.gz", provider.GetFileInfo("/app.js").Name);

        (provider, _) = CreateProvider(CreateWithVariants(), "gzip", new() { Gzip = false });
        Assert.Equal("app.js", provider.GetFileInfo("/app.js").Name);
    }
}
