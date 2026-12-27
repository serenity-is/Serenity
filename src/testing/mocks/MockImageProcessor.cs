using System.IO;

namespace Serenity.Testing;

public class MockUploadProcessor(IUploadStorage uploadStorage = null) : IUploadProcessor
{
    private readonly IUploadStorage uploadStorage = uploadStorage;

    public ProcessedUploadInfo Process(Stream fileContent, string filename, IUploadOptions options)
    {
        if (filename?.StartsWith("temporary/", StringComparison.Ordinal) == true)
            return new ProcessedUploadInfo() { TemporaryFile = filename, IsImage = false };

        return new ProcessedUploadInfo() { TemporaryFile = "temporary/" +
            Guid.NewGuid().ToString("N") + Path.GetExtension(filename), IsImage = false };
    }
}