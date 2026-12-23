using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace Serenity.Web;

/// <summary>
/// Creates the response for a file read via <c>/upload/path</c>. It is shared by
/// <see cref="IUploadFileResponder"/> implementations so that all of them serve
/// uploaded files with the same content type and security headers.
/// </summary>
public static class UploadResponseHelper
{
    /// <summary>
    /// The <c>Content-Security-Policy</c> header value sent with files that are served inline
    /// with a content type that may contain active content, like SVG images. The <c>sandbox</c>
    /// directive disables scripts and gives the document an opaque origin when the file is opened
    /// directly in the browser, so a script in an uploaded file can't run in the application's origin.
    /// Displaying such a file in an <c>img</c> element is not affected.
    /// </summary>
    public const string SandboxContentSecurityPolicy =
        "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; sandbox";

    /// <summary>
    /// Returns true if files with the mime type are served inline, e.g. displayed
    /// by the browser instead of being downloaded as an attachment.
    /// </summary>
    /// <param name="mimeType">The mime type.</param>
    public static bool IsInlineMimeType(string? mimeType)
    {
        return mimeType is not null && (
            mimeType == "application/pdf" ||
            mimeType == "text/plain" ||
            mimeType.StartsWith("image/", StringComparison.Ordinal));
    }

    /// <summary>
    /// Returns true if the <see cref="SandboxContentSecurityPolicy"/> header should be sent
    /// with an inline file of the mime type. That is all inline types except PDF, as the
    /// built-in PDF viewers of some browsers do not work in a sandboxed document.
    /// </summary>
    /// <param name="mimeType">The mime type.</param>
    public static bool IsSandboxedMimeType(string? mimeType)
    {
        return IsInlineMimeType(mimeType) && mimeType != "application/pdf";
    }

    /// <summary>
    /// Creates the action result for an existing upload file and appends related response headers.
    /// PDF, plain text and image files are served inline with their own content type, others
    /// are served as an attachment with the <c>application/octet-stream</c> content type.
    /// The caller is responsible for validating the path, checking that the file exists,
    /// and checking the read access.
    /// </summary>
    /// <param name="uploadStorage">The upload storage.</param>
    /// <param name="pathInfo">The path of the file in the upload storage.</param>
    /// <param name="responseHeaders">The response headers.</param>
    /// <returns>An action result based on the file mime type.</returns>
    public static IActionResult CreateResult(IUploadStorage uploadStorage, string pathInfo,
        IHeaderDictionary responseHeaders)
    {
        ArgumentNullException.ThrowIfNull(uploadStorage);
        ArgumentNullException.ThrowIfNull(pathInfo);
        ArgumentNullException.ThrowIfNull(responseHeaders);

        var mimeType = KnownMimeTypes.Get(pathInfo);

        responseHeaders.Append("X-Content-Type-Options", "nosniff");

        if (IsInlineMimeType(mimeType))
        {
            if (IsSandboxedMimeType(mimeType))
                responseHeaders.Append("Content-Security-Policy", SandboxContentSecurityPolicy);

            return new FileStreamResult(uploadStorage.OpenFile(pathInfo), mimeType);
        }

        // not the class in System.Net.Mime, which writes a mail header, whose long encoded names are folded into lines
        var contentDisposition = new ContentDispositionHeaderValue("attachment");
        contentDisposition.SetHttpFileName(System.IO.Path.GetFileName(pathInfo));

        responseHeaders.Append("Content-Disposition", contentDisposition.ToString());

        // opened last, so that nothing before can leave it open
        return new FileStreamResult(uploadStorage.OpenFile(pathInfo), "application/octet-stream");
    }
}
