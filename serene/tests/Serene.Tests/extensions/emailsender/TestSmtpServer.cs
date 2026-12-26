using System.IO;
using System.Net;
using System.Net.Sockets;

namespace Serenity.Extensions;

/// <summary>A mail server on this computer that takes the emails of a test, but refuses the recipients with "refused".</summary>
internal sealed class TestSmtpServer : IDisposable
{
    private readonly TcpListener listener = new(IPAddress.Loopback, 0);
    private readonly List<string> accepted = [];

    public TestSmtpServer()
    {
        listener.Start();
        Port = ((IPEndPoint)listener.LocalEndpoint).Port;
        _ = Task.Run(RunAsync);
    }

    public int Port { get; }

    public string[] Accepted
    {
        get
        {
            lock (accepted)
                return [.. accepted];
        }
    }

    private async Task RunAsync()
    {
        try
        {
            while (true)
            {
                using var client = await listener.AcceptTcpClientAsync();
                await ServeAsync(client);
            }
        }
        catch (Exception ex) when (ex is SocketException or ObjectDisposedException or IOException)
        {
            // the test is over
        }
    }

    private async Task ServeAsync(TcpClient client)
    {
        using var reader = new StreamReader(client.GetStream());
        using var writer = new StreamWriter(client.GetStream()) { NewLine = "\r\n", AutoFlush = true };
        await writer.WriteLineAsync("220 test");
        while (await reader.ReadLineAsync() is { } line)
        {
            if (line.StartsWith("RCPT TO:", StringComparison.OrdinalIgnoreCase))
            {
                var refused = line.Contains("refused", StringComparison.Ordinal);
                if (!refused)
                    lock (accepted)
                        accepted.Add(line["RCPT TO:<".Length..line.IndexOf('>', StringComparison.Ordinal)]);
                await writer.WriteLineAsync(refused ? "550 No such user" : "250 OK");
            }
            else if (line == "DATA")
            {
                await writer.WriteLineAsync("354 Go on");
                while (await reader.ReadLineAsync() is { } data && data != ".") { }
                await writer.WriteLineAsync("250 OK");
            }
            else
            {
                await writer.WriteLineAsync(line == "QUIT" ? "221 Bye" : "250 OK");
                if (line == "QUIT")
                    return;
            }
        }
    }

    public void Dispose() => listener.Stop();
}
