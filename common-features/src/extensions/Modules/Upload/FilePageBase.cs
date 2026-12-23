using Microsoft.AspNetCore.Http;

namespace Serenity.Extensions;

/// <summary>
/// Base page for the uploaded files. It serves them, and takes the temporary uploads of the upload editors and of the HTML
/// editor. The derived page gets the routes too, so don't repeat them on an action that you override.
/// </summary>
/// <param name="uploadStorage">Upload storage</param>
/// <param name="uploadProcessor">Upload processor</param>
/// <param name="permissions">Permission service</param>
/// <param name="uploadSettings">Upload settings, with the permission for the temporary uploads</param>
/// <param name="localizer">Text localizer</param>
public abstract class FilePageBase(IUploadStorage uploadStorage, IUploadProcessor uploadProcessor,
    IPermissionService permissions, IOptions<UploadSettings> uploadSettings, ITextLocalizer localizer) : Controller
{
    private readonly IUploadStorage uploadStorage = uploadStorage ?? throw new ArgumentNullException(nameof(uploadStorage));
    private readonly IUploadProcessor uploadProcessor = uploadProcessor ?? throw new ArgumentNullException(nameof(uploadProcessor));
    private readonly IPermissionService permissions = permissions ?? throw new ArgumentNullException(nameof(permissions));
    private readonly IOptions<UploadSettings> uploadSettings = uploadSettings ?? throw new ArgumentNullException(nameof(uploadSettings));
    private readonly ITextLocalizer localizer = localizer ?? throw new ArgumentNullException(nameof(localizer));

    /// <summary>
    /// Serves an uploaded file.
    /// </summary>
    /// <param name="pathInfo">The path of the file</param>
    /// <param name="responder">The responder, which checks who can read it</param>
    [Route("upload/{*pathInfo}")]
    public virtual IActionResult Read(string pathInfo,
        [FromServices] IUploadFileResponder responder)
    {
        return responder.Read(pathInfo, Response.Headers);
    }

    /// <summary>
    /// Takes a temporary upload of an upload editor.
    /// </summary>
    [Route("File/TemporaryUpload")]
    [AcceptVerbs("POST")]
    public virtual ActionResult TemporaryUpload()
    {
        var response = this.ExecuteMethod(HandleUploadRequest);

        if (!((string?)Request.Headers.Accept ?? "").Contains("json", StringComparison.Ordinal))
            response.ContentType = "text/plain";

        return response;
    }

    /// <summary>
    /// Takes a temporary upload of the HTML editor, which expects a response of its own.
    /// </summary>
    [Route("File/TemporaryUploadCK")]
    [AcceptVerbs("POST"), IgnoreAntiforgeryToken]
    public virtual ActionResult TemporaryUploadCK()
    {
        static JsonResult error(string? message) => new(new
        {
            uploaded = 0,
            error = new
            {
                message
            }
        });

        if (!permissions.HasPermission(uploadSettings.Value.TemporaryUploadPermission!))
            return error(CoreTexts.Authorization.AccessDenied.ToString(localizer));

        UploadResponse response;
        try
        {
            response = HandleUploadRequest();
        }
        catch (Exception exception)
        {
            // logs it, and has the message only if it is one for the user, e.g. that the file type is not allowed
            response = exception.ConvertToResponse<UploadResponse>(HttpContext);
        }

        if (response.Error != null)
            return error(response.Error.Message);

        return new JsonResult(new
        {
            uploaded = 1,
            fileName = response.TemporaryFile,
            url = VirtualPathUtility.ToAbsolute(HttpContext,
                uploadStorage.GetFileUrl(response.TemporaryFile!))
        });
    }

    /// <summary>
    /// Gets the options for a temporary upload, e.g. the size of the thumbnail.
    /// </summary>
    /// <param name="uploadIntent">The upload intent of the editor, if it has one</param>
    protected virtual IUploadOptions GetUploadOptions(string? uploadIntent)
    {
        return new UploadOptions
        {
            ThumbWidth = 160,
            ThumbHeight = 120,
            ThumbMode = ImageScaleMode.PreserveRatioNoFill
        };
    }

    /// <summary>
    /// Checks the permission and processes the file of the request.
    /// </summary>
    protected virtual UploadResponse HandleUploadRequest()
    {
        // see UploadSettings:TemporaryUploadPermission in appsettings.json, "?" (logged-in users) by default
        permissions.ValidatePermission(uploadSettings.Value.TemporaryUploadPermission, localizer);

        if (Request.Form.Files.Count != 1)
            throw ArgumentExceptions.OutOfRange(Request.Form.Files);

        var file = Request.Form.Files[0];
        ArgumentException.ThrowIfNullOrEmpty(file?.FileName);

        var uploadInfo = uploadProcessor.Process(file.OpenReadStream(),
            System.IO.Path.GetFileName(file.FileName), GetUploadOptions(Request.Query["uploadIntent"]));

        return new UploadResponse()
        {
            TemporaryFile = uploadInfo.TemporaryFile,
            Size = uploadInfo.FileSize,
            IsImage = uploadInfo.IsImage,
            Width = uploadInfo.ImageWidth,
            Height = uploadInfo.ImageHeight
        };
    }

    /// <summary>
    /// The response for a temporary upload.
    /// </summary>
    protected class UploadResponse : ServiceResponse
    {
        /// <summary>The name of the temporary file.</summary>
        public string? TemporaryFile { get; set; }

        /// <summary>The size of the file in bytes.</summary>
        public long Size { get; set; }

        /// <summary>Whether the file is an image.</summary>
        public bool IsImage { get; set; }

        /// <summary>The width of the image.</summary>
        public int Width { get; set; }

        /// <summary>The height of the image.</summary>
        public int Height { get; set; }
    }
}
