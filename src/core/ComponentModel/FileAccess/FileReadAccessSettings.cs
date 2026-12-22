using Microsoft.Extensions.Options;

namespace Serenity.Web;

/// <summary>
/// Settings for file read access control.
/// </summary>
[DefaultSectionKey(SectionKey)]
public class FileReadAccessSettings : IOptions<FileReadAccessSettings>
{
    /// <summary>
    /// The default section key in appsettings.json
    /// </summary>
    public const string SectionKey = "FileReadAccess";

    /// <summary>
    /// Permission that bypasses all file read access checks.
    /// You may set this to a special permission like "Administration:General"
    /// to allow administrators to read all files.
    /// </summary>
    public string? BypassPermission { get; set; }

    /// <summary>
    /// The permission that lets the users who can't open the record of a file read it, when the field
    /// has no FileReadAccess attribute, or has one without a permission.
    /// Default is "*" for compat, e.g. anyone who has the address of a file can read it. Set it to "DENY"
    /// to allow only the users who can open the record, and use FileReadPermission for the fields whose
    /// files are for others too, e.g. the images of the products.
    /// </summary>
    public string? DefaultPermission { get; set; } = "*";

    /// <summary>
    /// Permission to check when the metadata of the file is missing, or doesn't tell which record the
    /// file is of. Default is null, e.g. DefaultPermission is used.
    /// </summary>
    public string? MissingMetadataPermission { get; set; }

    /// <summary>
    /// Regular expression patterns for paths and corresponding permissions that are handled before 
    /// checking file access permissions. Default is "^public/:*;^temporary/:*" for allowing public 
    /// access to files under "public/" and "temporary/".
    /// Separate multiple patterns with semicolon (;). The format is "pattern:permission", where 
    /// pattern is a regular expression to match the file path, and permission is the permission 
    /// to check if the pattern matches. Use "*" for public access, "?" for logged-in users, 
    /// "NEVER" to block access or a specific permission. Patterns are evaluated in order,
    /// and the first match is used.
    /// </summary>
    public string? PathPermissions { get; set; } = "^public/:*;^temporary/:*";

    /// <summary>
    /// Whether to log access control decisions for debugging
    /// </summary>
    public bool? EnableAccessLogging { get; set; }

    /// <summary>
    /// Whether to return "forbidden" (403) result instead of the default "not found" (404).
    /// </summary>
    public bool? ReturnForbidResult { get; set; }

    /// <inheritdoc />
    public FileReadAccessSettings Value => this;
}