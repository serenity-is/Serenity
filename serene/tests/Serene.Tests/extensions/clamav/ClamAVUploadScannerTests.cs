namespace Serenity.Extensions;

public class ClamAVUploadScannerTests
{
    [Fact]
    public void Constructor_Throws_For_Null_Options()
    {
        Assert.Throws<ArgumentNullException>(() => new ClamAVUploadScanner(null!));
    }

    [Fact]
    public void Scan_Returns_When_Disabled()
    {
        var scanner = new ClamAVUploadScanner(new MockOptionsMonitor<ClamAVSettings>(
            new ClamAVSettings { Enabled = false }));
        using var stream = new System.IO.MemoryStream([1, 2, 3]);
        scanner.Scan(stream, "file.txt");
    }

    [Fact]
    public void Scan_Throws_FailedScan_When_Connection_Fails()
    {
        var scanner = new ClamAVUploadScanner(new MockOptionsMonitor<ClamAVSettings>(
            new ClamAVSettings { Enabled = true, Host = "127.0.0.1", Port = 1 }),
            NullTextLocalizer.Instance, new MockLogger<ClamAVUploadScanner>());

        using var stream = new System.IO.MemoryStream([1, 2, 3]);
        var error = Assert.Throws<ValidationError>(() => scanner.Scan(stream, "file.txt"));
        Assert.Equal("FailedScan", error.ErrorCode);
    }

    /// <summary>A server that reads a file, and then calls the action with the connection.</summary>
    private static System.Net.Sockets.TcpListener StartServer(Action<System.Net.Sockets.NetworkStream> answer)
    {
        var listener = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, 0);
        listener.Start();
        _ = Task.Run(async () =>
        {
            using var client = await listener.AcceptTcpClientAsync();
            using var stream = client.GetStream();
            // the command, then blocks with their length before them, until an empty one
            var header = new byte[4];
            while (stream.ReadByte() is > 0) { }
            while (true)
            {
                await stream.ReadExactlyAsync(header);
                var length = System.Buffers.Binary.BinaryPrimitives.ReadInt32BigEndian(header);
                if (length == 0)
                    break;
                await stream.ReadExactlyAsync(new byte[length]);
            }
            answer(stream);
        });
        return listener;
    }

    private static ClamAVUploadScanner CreateScanner(System.Net.Sockets.TcpListener server, Action<ClamAVSettings>? configure = null)
    {
        var settings = new ClamAVSettings { Host = "127.0.0.1", Port = ((System.Net.IPEndPoint)server.LocalEndpoint).Port };
        configure?.Invoke(settings);
        return new ClamAVUploadScanner(new MockOptionsMonitor<ClamAVSettings>(settings), NullTextLocalizer.Instance, new MockLogger<ClamAVUploadScanner>());
    }

    [Fact]
    public void Scan_Takes_A_File_Over_25_MB()
    {
        using var server = StartServer(stream => stream.Write("stream: OK\0"u8));
        using var file = new System.IO.MemoryStream(new byte[26 * 1024 * 1024]);
        CreateScanner(server).Scan(file, "file.bin");
    }

    [Fact]
    public void Scan_Refuses_A_File_Over_The_Limit_With_Its_Size()
    {
        using var server = StartServer(_ => { });
        using var file = new System.IO.MemoryStream(new byte[2048]);
        var error = Assert.Throws<ValidationError>(() => CreateScanner(server, x => x.MaxStreamSize = 1024).Scan(file, "file.bin"));
        Assert.Equal("UploadFileTooBig", error.ErrorCode);
    }

    [Fact]
    public void Scan_Refuses_A_File_When_The_Server_Does_Not_Answer_In_Time()
    {
        using var release = new System.Threading.ManualResetEventSlim();
        using var server = StartServer(_ => release.Wait(TimeSpan.FromSeconds(30)));
        using var file = new System.IO.MemoryStream([1, 2, 3]);
        var watch = System.Diagnostics.Stopwatch.StartNew();
        var error = Assert.Throws<ValidationError>(() => CreateScanner(server, x => x.TimeoutSeconds = 1).Scan(file, "file.bin"));
        release.Set();
        Assert.Equal("FailedScan", error.ErrorCode);
        Assert.InRange(watch.Elapsed.TotalSeconds, 0, 20);
    }
}

