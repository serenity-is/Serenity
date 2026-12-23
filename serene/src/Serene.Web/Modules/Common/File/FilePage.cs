namespace Serene.Common.Pages;

public class FilePage(IUploadStorage uploadStorage, IUploadProcessor uploadProcessor,
    IPermissionService permissions, IOptions<UploadSettings> uploadSettings, ITextLocalizer localizer)
    : FilePageBase(uploadStorage, uploadProcessor, permissions, uploadSettings, localizer)
{
}
