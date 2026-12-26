using nClam;
using System.IO;

namespace Serenity.Extensions;

/// <summary>
/// Implementation of <see cref="IUploadAVScanner"/> which connects to ClamAV service
/// </summary>
/// <remarks>
/// Creates a new instance of the class.
/// </remarks>
/// <param name="options">Options</param>
/// <param name="localizer">Text localizer</param>
/// <param name="logger">Logger</param>
/// <exception cref="ArgumentNullException">One of arguments is null</exception>
public class ClamAVUploadScanner(IOptionsMonitor<ClamAVSettings> options,
    ITextLocalizer? localizer = null,
    ILogger<ClamAVUploadScanner>? logger = null) : IUploadAVScanner
{
    private readonly IOptionsMonitor<ClamAVSettings> options = options ?? throw new ArgumentNullException(nameof(options));

    /// <summary>
    /// Processes a temporary upload stream, usually from the HTTP request files and
    /// returns false 
    /// </summary>
    /// <param name="stream">File content stream (usually from HTTP request files)</param>
    /// <param name="filename">The filename of the uploaded file (original name)</param>
    public void Scan(Stream stream, string filename)
    {
        try
        {
            var settings = options.CurrentValue;
            if (!settings.Enabled)
                return;

            // please install ClamAV on your server, otherwise all uploads will fail
            // it is assumed to be running at localhost:3310 by default
            // to disable AV scan, set ClamAV:Enabled to false in appsettings.json

            var host = settings.Host;
            if (string.IsNullOrEmpty(host))
                host = "localhost";
            var port = settings.Port;

            var clam = new ClamClient(host, port) { MaxStreamSize = settings.MaxStreamSize };

            if (stream.CanSeek && stream.Length > settings.MaxStreamSize)
                throw new ValidationError("UploadFileTooBig", null, string.Format(CultureInfo.CurrentCulture,
                    FileUploadTexts.UploadFileTooBig.ToString(localizer), UploadFormatting.FileSizeDisplay((int)Math.Min(settings.MaxStreamSize, int.MaxValue))));

            var timeout = settings.TimeoutSeconds > 0 ? TimeSpan.FromSeconds(settings.TimeoutSeconds) : Timeout.InfiniteTimeSpan;
            using var cancellation = new CancellationTokenSource(timeout);
            // the connection itself can't be cancelled, so the wait has the limit as well
            var scanResult = Task.Run(() => clam.SendAndScanFileAsync(stream, cancellation.Token))
                .WaitAsync(cancellation.Token).GetAwaiter().GetResult();

            switch (scanResult.Result)
            {
                case ClamScanResults.VirusDetected:
                    logger?.LogError(InformationalException.EventId,
                        "Virus {virus} found in file getting uploaded: {filename}",
                        scanResult.InfectedFiles!.First().VirusName,
                        filename);

                    throw new ValidationError("InfectedFile",
                        FileUploadTexts.InfectedFile.ToString(localizer));

                case ClamScanResults.Unknown:
                case ClamScanResults.Error:
                    // reaching here does not mean the uploaded file is virus free
                    // another antivirus might have deleted the temporary file before scan
                    logger?.LogError(InformationalException.EventId,
                        "Error occured during AV scan: {error}",
                        scanResult.RawResult);

                    throw new ValidationError("InfectedFileOrError",
                        FileUploadTexts.InfectedFileOrError.ToString(localizer));
            }
        }
        catch (Exception ex) when (ex is not ValidationError)
        {
            logger?.LogError(ex, "Error occured during AV scan (is ClamAV installed?)");

            throw new ValidationError("FailedScan",
                FileUploadTexts.FailedScan.ToString(localizer));
        }
    }
}