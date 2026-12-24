using Microsoft.Extensions.Options;

namespace Serenity.Web;

/// <summary>
/// Upload settings
/// </summary>
[DefaultSectionKey(SectionKey)]
public class UploadSettings : IOptions<UploadSettings>
{
    /// <summary>
    /// The default section key in appsettings.json
    /// </summary>
    public const string SectionKey = "UploadSettings";

    /// <summary>
    /// Semicolon separated list of custom metadata keys that are allowed to be set by client
    /// </summary>
    public string? EditableMetadataKeys { get; set; } = FileMetadataKeys.Description;

    /// <summary>
    /// List of blacklisted extensions
    /// </summary>
    public string? ExtensionBlacklist { get; set; } = ".;.asax;.compiled;.ascx;.asmx;.aspx;.bat;.cmd;.com;.config;.cshtml;" +
        ".dll;.jar;.jsp;.htm;.html;.htaccess;.htpasswd;.lnk;.php;.ps1;.vbe;.vbs";

    /// <summary>
    /// This allows including additional extensions in ExtensionBlacklist
    /// without having to write all the default extensions in ExtensionBlacklist
    /// </summary>
    public string? ExtensionBlacklistInclude { get; set; }

    /// <summary>
    /// This allows excluding some extensions from ExtensionBlacklist
    /// without having to write all the default extensions in ExtensionBlacklist
    /// </summary>
    public string? ExtensionBlacklistExclude { get; set; }

    /// <summary>
    /// List of whitelisted extensions; Even if an extension is in this list,
    /// it won't be allowed if it is also in the ExtensionBlacklist
    /// </summary>
    public string? ExtensionWhitelist { get; set; } = ".3gp;.7z;.ai;.avi;.bmp;.csv;.doc;.docx;.eps;.jpg;.jpeg;.json;" +
        ".gif;.gz;.ico;.mpg;.mpeg;.mp3;.mp4;.mkv;.mpp;.pdf;.png;.ppt;.pptx;.psd;" +
        ".rar;.rtf;.svg;.tif;.tiff;.txt;.vsd;.vsdx;.wav;.webm;.webp;.xls;.xlsx;.xml;" +
        ".xps;.zip;";

    /// <summary>
    /// This allows including additional extensions to ExtensionWhitelist
    /// without overriding all the default extensions in ExtensionWhitelist
    /// </summary>
    public string? ExtensionWhitelistInclude { get; set; }

    /// <summary>
    /// This allows excluding some extensions from ExtensionWhitelist
    /// without having to write all the default extensions in ExtensionWhitelist
    /// </summary>
    public string? ExtensionWhitelistExclude { get; set; }

    /// <summary>
    /// Permission (or permission expression) required to upload temporary files, e.g. via
    /// the "~/File/TemporaryUpload" route in the application templates. Default is "?",
    /// e.g. logged-in users. Set to "*" if anonymous users must be able to upload files,
    /// for example on a public sign-up form with a file editor.
    /// </summary>
    public string? TemporaryUploadPermission { get; set; } = SpecialPermissionKeys.LoggedIn;

    /// <summary>
    /// How many images are loaded and scaled at the same time, 4 by default, 1 at least. An image takes much more
    /// memory than its file. The others wait for their turn for up to 5 seconds, and are refused after that.
    /// </summary>
    public int MaxParallelImages { get; set; } = 4;

    /// <summary>
    /// How many temporary uploads of a signed-in user, which are not saved to a record yet, are kept, 1000 by default. The
    /// oldest ones of the user are deleted when there are more, so that they don't push out the ones of the other users. Zero
    /// turns the limit off. Each server counts the ones that it takes.
    /// </summary>
    public int MaxTemporaryFilesPerUser { get; set; } = 1000;

    /// <summary>
    /// The total size of the temporary uploads of a signed-in user that are kept, in megabytes, 2048 by default, see
    /// <see cref="MaxTemporaryFilesPerUser"/>. The last one is kept whatever its size is. Zero turns the limit off.
    /// </summary>
    public int MaxTemporaryMegabytesPerUser { get; set; } = 2048;

    /// <summary>
    /// Gets or sets the root path for uploads, default is "App_Data/upload/".
    /// </summary>
    public string? Path { get; set; }

    /// <summary>
    /// Gets or sets the root URL for uploads, default is "~/upload".
    /// </summary>
    public string? Url { get; set; }

    /// <summary>
    /// Initializes a new instance of the class.
    /// </summary>
    public UploadSettings()
    {
        Path = "App_Data/upload/";
        Url = "~/upload/";
    }

    /// <summary>
    /// Gets this instance.
    /// </summary>
    public UploadSettings Value => this;
}