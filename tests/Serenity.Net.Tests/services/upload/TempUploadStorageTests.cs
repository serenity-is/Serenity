using System.Threading;

namespace Serenity.Web;

public class TempUploadStorageTests
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(30);

    private sealed class ManualTime : TimeProvider
    {
        public TimeSpan Elapsed { get; set; }
        public Action? OnRead { get; set; }
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;

        public override long GetTimestamp()
        {
            OnRead?.Invoke();
            return Elapsed.Ticks;
        }
    }

    private sealed class PurgeCountingFileSystem : MockDiskUploadFileSystem, IDiskUploadFileSystem
    {
        private int purges;

        public int Purges => purges;
        public Action? OnPurge { get; set; }

        void IDiskUploadFileSystem.PurgeDirectory(string directoryToClean, TimeSpan? autoExpireTime, int? maxFilesInDirectory, string? checkFileName)
        {
            Interlocked.Increment(ref purges);
            OnPurge?.Invoke();
        }
    }

    private static TempUploadStorage Create(IDiskUploadFileSystem fileSystem, TimeProvider time) =>
        new(new() { RootPath = "/some/temporary", RootUrl = "/temporary/" }, fileSystem) { TimeProvider = time };

    /// <summary>Runs it in a thread of its own.</summary>
    private static Task Start(Action action) =>
        Task.Factory.StartNew(action, CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default);

    [Fact]
    public void Files_Of_A_Folder_That_Was_Never_Purged_Are_Kept()
    {
        var fileSystem = new MockDiskUploadFileSystem();
        fileSystem.CreateDirectory("/some/temporary");
        fileSystem.WriteAllText("/some/temporary/old.txt", "x");
        var logger = new RecordingLogger();

        var storage = new TempUploadStorage(new() { RootPath = "/some/temporary", RootUrl = "/temporary/" }, fileSystem, logger);
        storage.PurgeTemporaryFiles();

        Assert.False(fileSystem.FileExists("/some/temporary/.temporary"));
        Assert.True(fileSystem.FileExists("/some/temporary/old.txt"));
        Assert.Single(logger.Entries);
    }

    [Fact]
    public void Old_Files_Are_Purged_In_A_Folder_That_It_Did_Not_Create()
    {
        var root = System.IO.Directory.CreateTempSubdirectory("temp-upload-").FullName;
        try
        {
            var storage = new TempUploadStorage(new() { RootPath = root, RootUrl = "/temporary/" });
            Assert.True(System.IO.File.Exists(System.IO.Path.Combine(root, ".temporary")));

            var file = System.IO.Path.Combine(root, "old.txt");
            System.IO.File.WriteAllText(file, "x");
            System.IO.File.SetCreationTime(file, DateTime.Now.AddDays(-30));
            Assert.SkipUnless(System.IO.File.GetCreationTime(file) < DateTime.Now.AddDays(-29), "The creation time of a file can't be set on this system.");

            storage.PurgeTemporaryFiles();
            Assert.False(System.IO.File.Exists(file));
        }
        finally
        {
            System.IO.Directory.Delete(root, recursive: true);
        }
    }

    [Fact]
    public void The_Mark_Of_The_Folder_Is_Written_Again_When_It_Is_Deleted()
    {
        var fileSystem = new MockDiskUploadFileSystem();
        var storage = new TempUploadStorage(new() { RootPath = "/some/temporary", RootUrl = "/temporary/" }, fileSystem);
        var mark = fileSystem.Combine(storage.RootPath, ".temporary");
        Assert.True(fileSystem.FileExists(mark));

        fileSystem.DeleteFile(mark);
        storage.PurgeTemporaryFiles();
        Assert.True(fileSystem.FileExists(mark));

        // not again for the uploads that directly follow it
        fileSystem.DeleteFile(mark);
        storage.PurgeTemporaryFiles();
        Assert.False(fileSystem.FileExists(mark));
    }

    [Fact]
    public void Files_Are_Purged_At_Most_Once_A_Minute()
    {
        var fileSystem = new PurgeCountingFileSystem();
        var time = new ManualTime();
        var storage = Create(fileSystem, time);

        storage.PurgeTemporaryFiles();
        Assert.Equal(1, fileSystem.Purges);

        storage.PurgeTemporaryFiles();
        time.Elapsed += TimeSpan.FromSeconds(59);
        storage.PurgeTemporaryFiles();
        Assert.Equal(1, fileSystem.Purges);

        time.Elapsed += TimeSpan.FromSeconds(1);
        storage.PurgeTemporaryFiles();
        storage.PurgeTemporaryFiles();
        Assert.Equal(2, fileSystem.Purges);
    }

    [Fact]
    public async Task An_Upload_Does_Not_Wait_For_The_Purge_Of_Another_One()
    {
        using var started = new ManualResetEventSlim();
        using var proceed = new ManualResetEventSlim();
        var fileSystem = new PurgeCountingFileSystem
        {
            OnPurge = () =>
            {
                started.Set();
                proceed.Wait(Timeout);
            }
        };
        var time = new ManualTime();
        var storage = Create(fileSystem, time);

        var first = Start(storage.PurgeTemporaryFiles);
        try
        {
            Assert.True(started.Wait(Timeout, TestContext.Current.CancellationToken));

            await Start(storage.PurgeTemporaryFiles).WaitAsync(Timeout, TestContext.Current.CancellationToken);
            Assert.Equal(1, fileSystem.Purges);

            // it can take longer than a minute, e.g. in a folder on another server
            time.Elapsed += TimeSpan.FromMinutes(5);
            await Start(storage.PurgeTemporaryFiles).WaitAsync(Timeout, TestContext.Current.CancellationToken);
            Assert.Equal(1, fileSystem.Purges);
            Assert.False(first.IsCompleted);
        }
        finally
        {
            proceed.Set();
        }
        await first.WaitAsync(Timeout, TestContext.Current.CancellationToken);

        // the minute begins when it ends
        storage.PurgeTemporaryFiles();
        Assert.Equal(1, fileSystem.Purges);
        time.Elapsed += TimeSpan.FromMinutes(1);
        storage.PurgeTemporaryFiles();
        Assert.Equal(2, fileSystem.Purges);
    }

    [Fact]
    public async Task Uploads_At_The_Same_Time_Purge_Once()
    {
        // both see that the last purge is old enough, before one of them begins
        using var bothRead = new Barrier(2);
        var reads = 0;
        var fileSystem = new PurgeCountingFileSystem();
        var storage = Create(fileSystem, new ManualTime
        {
            OnRead = () =>
            {
                if (Interlocked.Increment(ref reads) <= 2)
                    Assert.True(bothRead.SignalAndWait(Timeout));
            }
        });

        await Task.WhenAll(Start(storage.PurgeTemporaryFiles), Start(storage.PurgeTemporaryFiles));

        Assert.Equal(1, fileSystem.Purges);
    }

    [Fact]
    public void A_Purge_That_Fails_Is_Tried_Again_After_A_Minute()
    {
        var fileSystem = new PurgeCountingFileSystem { OnPurge = () => throw new System.IO.IOException("no access") };
        var time = new ManualTime();
        var storage = Create(fileSystem, time);

        Assert.Throws<System.IO.IOException>(storage.PurgeTemporaryFiles);
        storage.PurgeTemporaryFiles();
        Assert.Equal(1, fileSystem.Purges);

        time.Elapsed += TimeSpan.FromMinutes(1);
        Assert.Throws<System.IO.IOException>(storage.PurgeTemporaryFiles);
        Assert.Equal(2, fileSystem.Purges);
    }

    /// <remarks>
    /// The storage remembers its last purge, so there must be only one of it for all requests.
    /// </remarks>
    [Fact]
    public void Uploads_Of_Different_Requests_Purge_Once()
    {
        var fileSystem = new PurgeCountingFileSystem();
        var services = new ServiceCollection();
        services.AddUploadStorage(x => (x.Path, x.Url) = ("App_Data/upload/", "~/upload/"));
        services.AddSingleton<IDiskUploadFileSystem>(fileSystem);
        services.AddSingleton<ITextLocalizer>(NullTextLocalizer.Instance);
        using var provider = services.BuildServiceProvider();

        var files = new HashSet<string>();
        for (var i = 0; i < 3; i++)
        {
            using var request = provider.CreateScope();
            files.Add(request.ServiceProvider.GetRequiredService<IUploadProcessor>()
                .Process(new System.IO.MemoryStream([1]), "a.txt", new UploadOptions()).TemporaryFile!);

            var storage = request.ServiceProvider.GetRequiredService<IUploadStorage>();
            storage.PurgeTemporaryFiles();
            Assert.All(files, x => Assert.True(storage.FileExists(x)));
        }

        Assert.Equal(1, fileSystem.Purges);
        Assert.Equal(3, files.Count);
    }
}
