namespace Serenity.Web;

/// <summary>
/// Limits the temporary uploads that are kept for each user, see <see cref="UploadSettings.MaxTemporaryFilesPerUser"/>.
/// </summary>
/// <param name="uploadStorage">The upload storage.</param>
/// <param name="maxFiles">The most files of a user, or zero for any number.</param>
/// <param name="maxSize">The most bytes of a user, or zero for any size.</param>
internal class TemporaryUploadLimiter(IUploadStorage uploadStorage, int maxFiles, long maxSize)
{
    private static readonly TimeSpan SweepInterval = TimeSpan.FromHours(1);

    private readonly ConcurrentDictionary<string, UserUploads> users = new(StringComparer.Ordinal);
    private long nextSweep;

    internal TimeProvider TimeProvider { get; set; } = TimeProvider.System;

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

            // the ones that are saved, or purged, in the meantime don't count, but this is not looked up for each upload
            if (IsOver(uploads) && uploads.AddedSinceCheck > maxFiles / 10)
            {
                uploads.AddedSinceCheck = 0;
                RemoveWhere(uploads, x => !uploadStorage.FileExists(x.Path));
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

    private bool IsOver(UserUploads uploads) =>
        (maxFiles > 0 && uploads.Files.Count > maxFiles) || (maxSize > 0 && uploads.Size > maxSize);

    private static void RemoveWhere(UserUploads uploads, Func<Upload, bool> predicate)
    {
        for (var node = uploads.Files.First; node != null;)
        {
            var next = node.Next;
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
