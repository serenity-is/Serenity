using Microsoft.Extensions.Options;

namespace Serenity.Web;

/// <summary>
/// Limits the temporary uploads that are kept for each user, see <see cref="UploadSettings.MaxTemporaryFilesPerUser"/>.
/// </summary>
/// <param name="uploadStorage">The upload storage.</param>
/// <param name="maxFiles">The most files of a user, or zero for any number.</param>
/// <param name="maxSize">The most bytes of a user, or zero for any size.</param>
public class TemporaryUploadLimiter(IUploadStorage uploadStorage, int maxFiles, long maxSize) : ITemporaryUploadLimiter
{
    private static readonly TimeSpan SweepInterval = TimeSpan.FromHours(1);
    private const int NewestToCheck = 100;

    private readonly ConcurrentDictionary<string, UserUploads> users = new(StringComparer.Ordinal);
    private long nextSweep;

    /// <summary>
    /// Creates an instance with the limits of the upload settings.
    /// </summary>
    /// <param name="uploadStorage">The upload storage.</param>
    /// <param name="settings">The upload settings, or null for the defaults.</param>
    public TemporaryUploadLimiter(IUploadStorage uploadStorage, IOptions<UploadSettings>? settings = null)
        : this(uploadStorage, (settings?.Value ?? new()).MaxTemporaryFilesPerUser, (settings?.Value ?? new()).MaxTemporaryMegabytesPerUser * 1024L * 1024L)
    {
    }

    internal TimeProvider TimeProvider { get; set; } = TimeProvider.System;

    /// <inheritdoc/>
    public void Add(ClaimsPrincipal? user, string path, long size)
    {
        if (UploadStorageExtensions.GetOwnerId(user) is { } userId)
            Add(userId, path, size);
    }

    /// <summary>
    /// Adds a new upload of a user, and deletes the oldest ones of the same user that are over the limit.
    /// </summary>
    public void Add(string userId, string path, long size)
    {
        if (maxFiles <= 0 && maxSize <= 0)
            return;

        var now = TimeProvider.GetUtcNow();
        Sweep(now);

        var uploads = users.GetOrAdd(userId, _ => new());
        lock (uploads)
        {
            uploads.Files.AddLast(new Upload(path, size, now));
            uploads.Size += size;
            uploads.AddedSinceCheck++;

            // the ones that are saved, or purged, in the meantime don't count. All of them are not looked up for each upload when there are
            // too many, only the newest ones, but they are when they are too large, as a few saved files can be the most of the size
            if (IsOver(uploads))
            {
                var checkAll = uploads.AddedSinceCheck > maxFiles / 10 || IsOverSize(uploads);
                if (checkAll)
                    uploads.AddedSinceCheck = 0;
                RemoveWhere(uploads, x => !uploadStorage.FileExists(x.Path), checkAll ? int.MaxValue : NewestToCheck);
            }

            while (IsOver(uploads) && uploads.Files.Count > 1)
            {
                var oldest = uploads.Files.First!.Value;
                uploads.Files.RemoveFirst();
                uploads.Size -= oldest.Size;
                try
                {
                    uploadStorage.DeleteFile(oldest.Path);
                }
                catch
                {
                    // e.g. it is being read, and it is purged later like the others
                }
            }
        }
    }

    private bool IsOver(UserUploads uploads) => (maxFiles > 0 && uploads.Files.Count > maxFiles) || IsOverSize(uploads);

    private bool IsOverSize(UserUploads uploads) => maxSize > 0 && uploads.Size > maxSize;

    private static void RemoveWhere(UserUploads uploads, Func<Upload, bool> predicate, int newest = int.MaxValue)
    {
        for (var node = uploads.Files.Last; node != null && newest-- > 0;)
        {
            var next = node.Previous;
            if (predicate(node.Value))
            {
                uploads.Files.Remove(node);
                uploads.Size -= node.Value.Size;
            }
            node = next;
        }
    }

    // forgets the ones that the storage doesn't keep any more
    private void Sweep(DateTimeOffset now)
    {
        var next = Interlocked.Read(ref nextSweep);
        if (now.UtcTicks < next || Interlocked.CompareExchange(ref nextSweep, (now + SweepInterval).UtcTicks, next) != next)
            return;

        foreach (var (userId, uploads) in users)
            lock (uploads)
            {
                RemoveWhere(uploads, x => x.Date < now - IO.TemporaryFileHelper.DefaultAutoExpireTime);
                if (uploads.Files.Count == 0)
                    users.TryRemove(new(userId, uploads));
            }
    }

    private sealed record Upload(string Path, long Size, DateTimeOffset Date);

    private sealed class UserUploads
    {
        public LinkedList<Upload> Files { get; } = new();
        public long Size { get; set; }
        public int AddedSinceCheck { get; set; }
    }
}
