namespace Serenity.Web;

/// <summary>
/// Limits the temporary uploads that are kept for each user, see <see cref="UploadSettings.MaxTemporaryFilesPerUser"/> and
/// <see cref="UploadSettings.MaxTemporaryMegabytesPerUser"/>. The upload processor counts the files that it takes. Code that writes
/// a temporary file for a user in another way counts it with this.
/// </summary>
public interface ITemporaryUploadLimiter
{
    /// <summary>
    /// Counts a new temporary file of a user, and deletes the oldest ones of the same user when there are too many of them. A file
    /// of a user who is not signed in is not counted.
    /// </summary>
    /// <param name="user">The user.</param>
    /// <param name="path">The path of the temporary file.</param>
    /// <param name="size">The size of the file in bytes.</param>
    void Add(ClaimsPrincipal? user, string path, long size);
}
