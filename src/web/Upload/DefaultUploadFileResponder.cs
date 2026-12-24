using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Serenity.Web;

/// <summary>
/// Default implementation of the upload file responder.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="DefaultUploadFileResponder"/> class.
/// </remarks>
/// <param name="uploadStorage">The upload storage.</param>
/// <param name="userAccessor">Gives the user, as a temporary file is only for the user who uploaded it</param>
/// <exception cref="ArgumentNullException"><paramref name="uploadStorage"/> is <c>null</c>.</exception>
public class DefaultUploadFileResponder(IUploadStorage uploadStorage, IUserAccessor? userAccessor = null) : IUploadFileResponder
{
    private readonly IUploadStorage uploadStorage = uploadStorage ?? throw new ArgumentNullException(nameof(uploadStorage));

    /// <inheritdoc />
    public IActionResult Read(string pathInfo, IHeaderDictionary responseHeaders)
    {
        if (!UploadPathHelper.IsSecureFileName(pathInfo) || !uploadStorage.FileExists(pathInfo) ||
            !uploadStorage.CanUseTemporaryFile(pathInfo, userAccessor?.User))
            return new NotFoundResult();

        return UploadResponseHelper.CreateResult(uploadStorage, pathInfo, responseHeaders);
    }
}