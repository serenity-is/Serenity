using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Net.Http.Headers;
using System.Net;

namespace Serenity.Web.Middleware;

/// <summary>
/// Dynamic script middleware that handles <c>/DynJS.axd/</c> and <c>/DynamicData/</c> paths.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="DynamicScriptMiddleware"/> class.
/// </remarks>
/// <param name="next">The next request delegate.</param>
public class DynamicScriptMiddleware(RequestDelegate next)
{
    private readonly RequestDelegate next = next;
    const string dynJSPath = "/DynJS.axd/";
    const string dynamicDataPath = "/DynamicData/";

    /// <summary>
    /// Invokes the middleware in the given context.
    /// </summary>
    /// <param name="context">The HTTP context.</param>
    public Task Invoke(HttpContext context)
    {
        string path = context.Request.Path.Value ?? string.Empty;
        bool dynJS = path.StartsWith(dynJSPath, StringComparison.OrdinalIgnoreCase);
        bool dynamicData = !dynJS && path.StartsWith(dynamicDataPath, StringComparison.OrdinalIgnoreCase);

        if (!dynJS && !dynamicData)
            return next.Invoke(context);

        var scriptKey = path;
        scriptKey = scriptKey[(dynJS ? dynJSPath.Length : dynamicDataPath.Length)..];

        string contentType;
        if (dynJS)
        {
            contentType = "text/javascript";
            if (scriptKey.EndsWith(".js", StringComparison.OrdinalIgnoreCase))
                scriptKey = scriptKey[0..^3];
            else if (scriptKey.EndsWith(".css", StringComparison.OrdinalIgnoreCase))
            {
                contentType = "text/css";
                scriptKey = scriptKey[0..^4];
            }
        }
        else
            contentType = "application/json";

        return ReturnScript(context, scriptKey, contentType, json: dynamicData);
    }

    /// <summary>
    /// Returns a dynamic script by its key. A missing script gets a 404 response. A script the user may not
    /// access gets a 403 response if the user is logged in, and the same 404 response as a missing script
    /// otherwise, so that an anonymous visitor can't tell which script keys (e.g. forms and lookups) exist.
    /// </summary>
    /// <param name="context">The HTTP context.</param>
    /// <param name="scriptKey">The script key.</param>
    /// <param name="contentType">The content type.</param>
    /// <param name="json"><c>true</c> to return JSON.</param>
    public async static Task ReturnScript(HttpContext context, string scriptKey, string contentType, bool json)
    {
        IScriptContent? scriptContent;
        try
        {
            scriptContent = context.RequestServices.GetRequiredService<IDynamicScriptManager>()
                .ReadScriptContent(scriptKey, json);
        }
        catch (ValidationError ve) when (ve.ErrorCode == "AccessDenied")
        {
            if (context.User?.IsLoggedIn() != true)
            {
                await NotFound(context);
                return;
            }

            context.Response.StatusCode = (int)HttpStatusCode.Forbidden;
            context.Response.Headers.CacheControl = "private, no-store";
            return;
        }

        if (scriptContent == null)
        {
            await NotFound(context);
            return;
        }

        var mediaType = new MediaTypeHeaderValue(contentType)
        {
            Encoding = Encoding.UTF8
        };
        context.Response.ContentType = mediaType.ToString();

        var version = context.Request.Query["v"].ToString();
        if (version.Length > 0 && version != scriptContent.Hash)
        {
            // a page that is open for a while asks for the content it knows, which is not the current one. If this
            // was kept for that address, it would come back when the script has its earlier content again
            context.Response.Headers.CacheControl = "private, no-store";
        }
        else
        {
            var cacheControl = new CacheControlHeaderValue
            {
                MaxAge = TimeSpan.FromDays(365)
            };

            // allow CDNs to cache anonymous resources
            if (version.Length > 0 &&
                context.User?.IsLoggedIn() != true)
                cacheControl.Public = true;
            else
                cacheControl.Private = true;

            cacheControl.MustRevalidate = false;
            context.Response.GetTypedHeaders().CacheControl = cacheControl;
        }

        byte[] contentBytes = scriptContent.Content;
        if (scriptContent.CanCompress)
        {
            // also when it is sent uncompressed, as a cache may otherwise give that to all clients
            context.Response.Headers.Vary = AcceptEncodingHelper.AddToVary(context.Response.Headers.Vary);

            var encoding = AcceptEncodingHelper.Select(context.Request.Headers.AcceptEncoding, "br", "gzip");
            if (encoding != null)
            {
                context.Response.Headers.ContentEncoding = encoding;
                contentBytes = encoding == "br" ? scriptContent.BrotliContent : scriptContent.CompressedContent;
            }
        }

        await WriteWithIfModifiedSinceControl(context, contentBytes,
            scriptContent.Time);
    }

    private static async Task NotFound(HttpContext context)
    {
        context.Response.StatusCode = (int)HttpStatusCode.NotFound;
        // not cached, as the script may be registered later, or the user may log in
        context.Response.Headers.CacheControl = "private, no-store";
        await context.Response.WriteAsync("File not found!");
    }

    /// <summary>
    /// Writes file content to the response with If-Modified-Since control.
    /// </summary>
    /// <param name="context">The HTTP context.</param>
    /// <param name="bytes">The content bytes.</param>
    /// <param name="lastWriteTime">The last write time.</param>
    /// <exception cref="ArgumentNullException"><paramref name="context"/> is <c>null</c>.</exception>
    public async static Task WriteWithIfModifiedSinceControl(HttpContext context, byte[] bytes, DateTime lastWriteTime)
    {
        ArgumentNullException.ThrowIfNull(context);

        string? ifModifiedSince = context.Request.Headers.IfModifiedSince;
        if (ifModifiedSince != null && ifModifiedSince.Length > 0)
        {
            if (DateTime.TryParseExact(ifModifiedSince, "R", Invariants.DateTimeFormat, DateTimeStyles.None,
                out DateTime date))
            {
                if (date.Year == lastWriteTime.Year &&
                    date.Month == lastWriteTime.Month &&
                    date.Day == lastWriteTime.Day &&
                    date.Hour == lastWriteTime.Hour &&
                    date.Minute == lastWriteTime.Minute &&
                    date.Second == lastWriteTime.Second)
                {
                    context.Response.StatusCode = (int)HttpStatusCode.NotModified;
                    return;
                }
            }
        }

        var utcNow = DateTime.UtcNow;
        if (lastWriteTime >= utcNow)
            lastWriteTime = utcNow;

        context.Response.GetTypedHeaders().LastModified = lastWriteTime;
        await context.Response.Body.WriteAsync(bytes.AsMemory(0, bytes.Length));
    }
}
