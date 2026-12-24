namespace Serenity.Web;

public class DefaultUploadFileResponderTests
{
    private static MockUploadStorage CreateStorage()
    {
        return new MockUploadStorage(fs: new MockDiskUploadFileSystem());
    }

    private static void WriteFile(IUploadStorage storage, string path, string content)
    {
        using var ms = new System.IO.MemoryStream(Encoding.UTF8.GetBytes(content));
        storage.WriteFile(path, ms, OverwriteOption.Overwrite);
    }

    [Fact]
    public void Constructor_Throws_When_UploadStorage_Is_Null()
    {
        Assert.Throws<ArgumentNullException>(() => new DefaultUploadFileResponder(null!));
    }

    [Fact]
    public void Read_Returns_NotFound_For_Unsafe_Path()
    {
        var responder = new DefaultUploadFileResponder(CreateStorage());
        var headers = new HeaderDictionary();

        Assert.IsType<NotFoundResult>(responder.Read("../test.png", headers));
        Assert.IsType<NotFoundResult>(responder.Read("..\\test.png", headers));
        Assert.IsType<NotFoundResult>(responder.Read(null!, headers));
    }

    [Fact]
    public void Read_Returns_NotFound_When_File_Does_Not_Exist()
    {
        var responder = new DefaultUploadFileResponder(CreateStorage());
        var result = responder.Read("missing.png", new HeaderDictionary());

        Assert.IsType<NotFoundResult>(result);
    }

    [Theory]
    [InlineData("test.png", "image/png")]
    [InlineData("test.pdf", "application/pdf")]
    [InlineData("test.txt", "text/plain")]
    public void Read_Returns_FileStreamResult_For_Inline_Mime_Types(string path, string expectedMime)
    {
        var storage = CreateStorage();
        WriteFile(storage, path, "content");
        var responder = new DefaultUploadFileResponder(storage);
        var headers = new HeaderDictionary();

        var result = Assert.IsType<FileStreamResult>(responder.Read(path, headers));

        Assert.Equal(expectedMime, result.ContentType);
        Assert.Equal("nosniff", headers["X-Content-Type-Options"].ToString());
        Assert.False(headers.ContainsKey("Content-Disposition"));
    }

    [Fact]
    public void Read_Does_Not_Repeat_The_Header_That_The_Application_Sets_For_All_Responses()
    {
        var storage = CreateStorage();
        WriteFile(storage, "test.png", "content");
        var headers = new HeaderDictionary { ["X-Content-Type-Options"] = "nosniff" };

        new DefaultUploadFileResponder(storage).Read("test.png", headers);

        Assert.Equal("nosniff", headers["X-Content-Type-Options"].ToString());
    }

    [Theory]
    [InlineData("test.svg")]
    [InlineData("test.SVG")]
    [InlineData("test.svgz")]
    public void Read_Serves_Svg_As_Image_With_Sandbox_Policy(string path)
    {
        var storage = CreateStorage();
        WriteFile(storage, path, "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>");
        var responder = new DefaultUploadFileResponder(storage);
        var headers = new HeaderDictionary();

        var result = Assert.IsType<FileStreamResult>(responder.Read(path, headers));

        // must stay image/svg+xml, otherwise it can't be displayed in an img element
        Assert.Equal("image/svg+xml", result.ContentType);
        Assert.False(headers.ContainsKey("Content-Disposition"));
        Assert.Equal(UploadResponseHelper.SandboxContentSecurityPolicy,
            headers["Content-Security-Policy"].ToString());
    }

    [Theory]
    [InlineData("test.png")]
    [InlineData("test.jpg")]
    [InlineData("test.txt")]
    public void Read_Sends_Sandbox_Policy_For_Other_Inline_Types(string path)
    {
        var storage = CreateStorage();
        WriteFile(storage, path, "content");
        var responder = new DefaultUploadFileResponder(storage);
        var headers = new HeaderDictionary();

        Assert.IsType<FileStreamResult>(responder.Read(path, headers));

        Assert.Equal(UploadResponseHelper.SandboxContentSecurityPolicy,
            headers["Content-Security-Policy"].ToString());
    }

    [Fact]
    public void Read_Does_Not_Send_Sandbox_Policy_For_Pdf()
    {
        var storage = CreateStorage();
        WriteFile(storage, "test.pdf", "content");
        var responder = new DefaultUploadFileResponder(storage);
        var headers = new HeaderDictionary();

        var result = Assert.IsType<FileStreamResult>(responder.Read("test.pdf", headers));

        Assert.Equal("application/pdf", result.ContentType);
        Assert.False(headers.ContainsKey("Content-Security-Policy"));
    }

    [Fact]
    public void Read_Returns_Octet_Stream_And_ContentDisposition_For_Other_Types()
    {
        var storage = CreateStorage();
        WriteFile(storage, "test.zip", "content");
        var responder = new DefaultUploadFileResponder(storage);
        var headers = new HeaderDictionary();

        var result = Assert.IsType<FileStreamResult>(responder.Read("test.zip", headers));

        Assert.Equal("application/octet-stream", result.ContentType);
        Assert.Contains("attachment", headers["Content-Disposition"].ToString());
        Assert.False(headers.ContainsKey("Content-Security-Policy"));
    }

    [Fact]
    public void SandboxContentSecurityPolicy_Disables_Scripts()
    {
        var directives = UploadResponseHelper.SandboxContentSecurityPolicy
            .Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

        // a sandbox directive without any allow-* token, and no script source
        Assert.Contains("sandbox", directives);
        Assert.Contains("default-src 'none'", directives);
        Assert.DoesNotContain(directives, x => x.StartsWith("script-src", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("application/pdf", true, false)]
    [InlineData("text/plain", true, true)]
    [InlineData("image/png", true, true)]
    [InlineData("image/svg+xml", true, true)]
    [InlineData("text/html", false, false)]
    [InlineData("text/xml", false, false)]
    [InlineData("application/octet-stream", false, false)]
    [InlineData(null, false, false)]
    public void UploadResponseHelper_Classifies_Mime_Types(string? mimeType, bool inline, bool sandboxed)
    {
        Assert.Equal(inline, UploadResponseHelper.IsInlineMimeType(mimeType));
        Assert.Equal(sandboxed, UploadResponseHelper.IsSandboxedMimeType(mimeType));
    }

    [Fact]
    public void Read_Writes_A_Long_Name_Without_Line_Breaks()
    {
        var name = "Müşteri Sözleşmesi Taslağı " + new string('ş', 60) + ".docx";
        var storage = CreateStorage();
        WriteFile(storage, "a/" + name, "content");
        var headers = new HeaderDictionary();

        var result = Assert.IsType<FileStreamResult>(new DefaultUploadFileResponder(storage).Read("a/" + name, headers));
        result.FileStream.Dispose();

        var header = headers["Content-Disposition"].ToString();
        Assert.All(header, x => Assert.InRange(x, ' ', '~'));
        Assert.StartsWith("attachment", header);
        Assert.Contains("filename*=UTF-8''" + Uri.EscapeDataString(name), header);
    }
}
