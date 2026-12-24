using System.IO.Compression;

namespace Serenity.Web.Middleware;

public class DynamicScriptMiddlewareTests
{
    private static (DynamicScriptMiddleware middleware, MockDynamicScriptManager manager, DefaultHttpContext context, Func<bool> nextCalled) Create(string path)
    {
        var manager = new MockDynamicScriptManager();
        var services = new ServiceCollection()
            .AddSingleton<IDynamicScriptManager>(manager)
            .BuildServiceProvider();
        var context = new DefaultHttpContext { RequestServices = services };
        context.Request.Path = path;
        context.Response.Body = new System.IO.MemoryStream();
        bool called = false;
        var middleware = new DynamicScriptMiddleware(_ => { called = true; return Task.CompletedTask; });
        return (middleware, manager, context, () => called);
    }

    private static string ReadBody(HttpContext context)
    {
        context.Response.Body.Position = 0;
        using var reader = new System.IO.StreamReader(context.Response.Body);
        return reader.ReadToEnd();
    }

    [Fact]
    public async Task Invoke_Calls_Next_For_Other_Paths()
    {
        var (middleware, _, context, nextCalled) = Create("/other");

        await middleware.Invoke(context);

        Assert.True(nextCalled());
    }

    [Fact]
    public async Task Invoke_Serves_JavaScript_For_DynJS()
    {
        var (middleware, manager, context, nextCalled) = Create("/DynJS.axd/MyScript.js");
        manager.ReadScriptContentCallback = (name, json) =>
        {
            Assert.Equal("MyScript", name);
            Assert.False(json);
            return new ScriptContent("alert(1)"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);
        };

        await middleware.Invoke(context);

        Assert.False(nextCalled());
        Assert.Contains("text/javascript", context.Response.ContentType);
        Assert.Equal("alert(1)", ReadBody(context));
    }

    [Fact]
    public async Task Invoke_Serves_Css_For_DynJS_Css()
    {
        var (middleware, manager, context, _) = Create("/DynJS.axd/MyStyle.css");
        manager.ReadScriptContentCallback = (name, _) =>
        {
            Assert.Equal("MyStyle", name);
            return new ScriptContent("body{}"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);
        };

        await middleware.Invoke(context);

        Assert.Contains("text/css", context.Response.ContentType);
    }

    [Fact]
    public async Task Invoke_Serves_Json_For_DynamicData()
    {
        var (middleware, manager, context, _) = Create("/DynamicData/MyData");
        manager.ReadScriptContentCallback = (name, json) =>
        {
            Assert.Equal("MyData", name);
            Assert.True(json);
            return new ScriptContent("{}"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);
        };

        await middleware.Invoke(context);

        Assert.Contains("application/json", context.Response.ContentType);
    }

    [Fact]
    public async Task ReturnScript_Returns_NotFound_When_Content_Null()
    {
        var (_, _, context, _) = Create("/DynJS.axd/Unknown.js");

        await DynamicScriptMiddleware.ReturnScript(context, "Unknown", "text/javascript", json: false);

        Assert.Equal(404, context.Response.StatusCode);
        Assert.Equal("File not found!", ReadBody(context));
        Assert.Equal("private, no-store", context.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task ReturnScript_Returns_Forbidden_On_AccessDenied_For_Logged_In_User()
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        context.User = new ClaimsPrincipal(new System.Security.Principal.GenericIdentity("user", "Test"));
        manager.ReadScriptContentCallback = (_, _) => throw new ValidationError("AccessDenied", null, "denied");

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Equal(403, context.Response.StatusCode);
        Assert.Equal("private, no-store", context.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task ReturnScript_Returns_Same_NotFound_As_Missing_On_AccessDenied_For_Anonymous()
    {
        var (_, _, missing, _) = Create("/DynJS.axd/Missing.js");
        await DynamicScriptMiddleware.ReturnScript(missing, "Missing", "text/javascript", json: false);

        var (_, manager, denied, _) = Create("/DynJS.axd/X.js");
        manager.ReadScriptContentCallback = (_, _) => throw new ValidationError("AccessDenied", null, "denied");
        await DynamicScriptMiddleware.ReturnScript(denied, "X", "text/javascript", json: false);

        Assert.Equal(404, denied.Response.StatusCode);
        Assert.Equal(missing.Response.StatusCode, denied.Response.StatusCode);
        Assert.Equal(ReadBody(missing), ReadBody(denied));
        Assert.Equal(missing.Response.Headers.CacheControl.ToString(), denied.Response.Headers.CacheControl.ToString());
        Assert.Equal(missing.Response.ContentType, denied.Response.ContentType);
    }

    [Fact]
    public async Task ReturnScript_Rethrows_Other_Validation_Errors()
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        manager.ReadScriptContentCallback = (_, _) => throw new ValidationError("Other", null, "other");

        await Assert.ThrowsAsync<ValidationError>(() =>
            DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false));
    }

    [Fact]
    public async Task ReturnScript_Compresses_With_Brotli()
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        context.Request.Headers.AcceptEncoding = "br";
        manager.ReadScriptContentCallback = (_, _) =>
            new ScriptContent(System.Text.Encoding.UTF8.GetBytes(new string('a', 2000)), DateTime.UtcNow, CompressionLevel.Optimal);

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Equal("br", context.Response.Headers.ContentEncoding.ToString());
    }

    [Fact]
    public async Task ReturnScript_Compresses_With_Gzip()
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        context.Request.Headers.AcceptEncoding = "gzip";
        manager.ReadScriptContentCallback = (_, _) =>
            new ScriptContent(System.Text.Encoding.UTF8.GetBytes(new string('a', 2000)), DateTime.UtcNow, CompressionLevel.Optimal);

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Equal("gzip", context.Response.Headers.ContentEncoding.ToString());
    }

    [Theory]
    [InlineData("own", "public")]
    // e.g. the version of the texts that signed in users see
    [InlineData("other", "private")]
    [InlineData("1", "private")]
    [InlineData("", "private")]
    public async Task ReturnScript_Marks_Public_Cache_For_Anonymous_Only_With_The_Version_Of_The_Content(string version, string expected)
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        var content = new ScriptContent("x"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);
        var other = new ScriptContent("x and more"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);
        context.Request.QueryString = new QueryString("?v=" + (version == "own" ? content.Hash : version == "other" ? other.Hash : version));
        manager.ReadScriptContentCallback = (_, _) => content;

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Contains(expected, context.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task ReturnScript_Marks_Private_Cache_Otherwise()
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        manager.ReadScriptContentCallback = (_, _) =>
            new ScriptContent("x"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Contains("private", context.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task WriteWithIfModifiedSinceControl_Throws_For_Null_Context()
    {
        await Assert.ThrowsAsync<ArgumentNullException>(() =>
            DynamicScriptMiddleware.WriteWithIfModifiedSinceControl(null!, [1], DateTime.UtcNow));
    }

    [Fact]
    public async Task WriteWithIfModifiedSinceControl_Returns_NotModified()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new System.IO.MemoryStream();
        var lastWrite = new DateTime(2024, 1, 2, 3, 4, 5, DateTimeKind.Utc);
        context.Request.Headers.IfModifiedSince = lastWrite.ToString("R", System.Globalization.CultureInfo.InvariantCulture);

        await DynamicScriptMiddleware.WriteWithIfModifiedSinceControl(context, [1, 2], lastWrite);

        Assert.Equal(304, context.Response.StatusCode);
    }

    [Fact]
    public async Task WriteWithIfModifiedSinceControl_Writes_Content_And_LastModified()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new System.IO.MemoryStream();

        await DynamicScriptMiddleware.WriteWithIfModifiedSinceControl(context, [1, 2, 3],
            new DateTime(2024, 1, 2, 3, 4, 5, DateTimeKind.Utc));

        Assert.Equal(200, context.Response.StatusCode);
        Assert.Equal(3, context.Response.Body.Length);
        Assert.False(string.IsNullOrEmpty(context.Response.Headers.LastModified.ToString()));
    }

    [Theory]
    [InlineData("br, gzip", "br")]
    [InlineData("gzip, br", "br")]
    [InlineData("br;q=0, gzip", "gzip")]
    [InlineData("br; q=0, gzip;q=0", "")]
    [InlineData("br;q=0.5, gzip;q=0.8", "gzip")]
    [InlineData("*", "br")]
    [InlineData("*, br;q=0", "gzip")]
    [InlineData("*;q=0", "")]
    [InlineData("identity", "")]
    [InlineData("vibrant", "")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public async Task ReturnScript_Reads_Accept_Encoding_And_Sends_Vary(string? acceptEncoding, string expected)
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        context.Request.Headers.AcceptEncoding = acceptEncoding;
        manager.ReadScriptContentCallback = (_, _) =>
            new ScriptContent(System.Text.Encoding.UTF8.GetBytes(new string('a', 2000)), DateTime.UtcNow, CompressionLevel.Optimal);

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Equal(expected, context.Response.Headers.ContentEncoding.ToString());
        Assert.Equal("Accept-Encoding", context.Response.Headers.Vary.ToString());
    }

    [Fact]
    public async Task ReturnScript_Sends_Vary_With_NotModified_And_Keeps_The_Existing_One()
    {
        var time = new DateTime(2024, 1, 2, 3, 4, 5, DateTimeKind.Utc);
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        context.Request.Headers.IfModifiedSince = time.ToString("R", System.Globalization.CultureInfo.InvariantCulture);
        context.Response.Headers.Vary = "Origin";
        manager.ReadScriptContentCallback = (_, _) => new ScriptContent(new byte[2000], time, CompressionLevel.Optimal);

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Equal(304, context.Response.StatusCode);
        Assert.Equal("Origin,Accept-Encoding", context.Response.Headers.Vary.ToString());
    }

    [Fact]
    public async Task ReturnScript_Does_Not_Send_Vary_For_Content_That_Is_Never_Compressed()
    {
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        context.Request.Headers.AcceptEncoding = "br";
        manager.ReadScriptContentCallback = (_, _) =>
            new ScriptContent("x"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Equal("", context.Response.Headers.Vary.ToString());
    }

    [Theory]
    [InlineData(null, "private, max-age=31536000")]
    [InlineData("current", "public, max-age=31536000")]
    [InlineData("old", "private, no-store")]
    public async Task Content_Is_Kept_Only_When_It_Is_The_One_Of_The_Version(string? version, string expected)
    {
        var content = new ScriptContent("alert(1)"u8.ToArray(), DateTime.UtcNow, CompressionLevel.NoCompression);
        var (_, manager, context, _) = Create("/DynJS.axd/X.js");
        manager.ReadScriptContentCallback = (_, _) => content;
        if (version != null)
            context.Request.QueryString = new QueryString("?v=" + (version == "current" ? content.Hash : version));

        await DynamicScriptMiddleware.ReturnScript(context, "X", "text/javascript", json: false);

        Assert.Equal("alert(1)", ReadBody(context));
        Assert.Equal(expected.Split(", ").Order(), context.Response.Headers.CacheControl.ToString().Split(", ").Order());
    }
}
