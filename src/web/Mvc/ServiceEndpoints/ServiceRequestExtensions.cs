using Microsoft.AspNetCore.Connections;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.WebUtilities;

namespace Serenity.Services;

/// <summary>
/// Internal helpers for the requests and errors of services.
/// </summary>
internal static class ServiceRequestExtensions
{
    // larger ones are kept in a temporary file, which needs a folder that can be written to. The second one is for requests
    // that don't tell their length
    private const int MaxMemoryThreshold = 1024 * 1024;
    private const int DefaultMemoryThreshold = 128 * 1024;

    /// <summary>
    /// The status code that is commonly used for requests that are canceled by the client.
    /// </summary>
    public const int ClientClosedRequest = 499;

    /// <summary>
    /// Checks if the request has a JSON content type, e.g. <c>application/json</c> or <c>application/vnd.api+json</c>.
    /// </summary>
    public static bool HasJsonContent(this HttpRequest request)
    {
        return request.HasJsonContentType() ||
            // the ones that can't be parsed, e.g. because of an invalid parameter
            request.ContentType?.Split(';', ',')[0].Trim().Equals("application/json", StringComparison.OrdinalIgnoreCase) == true;
    }

    /// <summary>
    /// Checks if the request has, or might have, a body.
    /// </summary>
    public static bool HasBody(this HttpRequest request)
    {
        return request.HttpContext.Features.Get<IHttpRequestBodyDetectionFeature>()?.CanHaveBody ??
            request.ContentLength > 0;
    }

    /// <summary>
    /// Receives the body of a JSON request completely, so that nothing that is opened after has to wait for the client.
    /// </summary>
    public static async Task ReceiveJsonContentAsync(this HttpRequest request)
    {
        if (!request.HasBody() || !request.HasJsonContent())
            return;

        if (!request.Body.CanSeek)
        {
            request.EnableBuffering(bufferThreshold: request.ContentLength is > 0 and <= MaxMemoryThreshold ?
                (int)request.ContentLength.Value : DefaultMemoryThreshold);
        }

        await request.Body.DrainAsync(request.HttpContext.RequestAborted);
        request.Body.Position = 0;
    }

    /// <summary>
    /// Checks if the exception is only there because the client canceled the request.
    /// </summary>
    public static bool IsCanceledByClient(this Exception exception, HttpContext? httpContext)
    {
        if (httpContext?.RequestAborted.IsCancellationRequested != true)
            return false;

        for (var ex = exception; ex != null; ex = ex.InnerException)
            if (ex is OperationCanceledException or ConnectionResetException or BadHttpRequestException)
                return true;

        return false;
    }

    /// <summary>
    /// Gets the status code of the response for an exception.
    /// </summary>
    public static int GetServiceStatusCode(this Exception exception, HttpContext? httpContext)
    {
        return exception switch
        {
            ValidationError => StatusCodes.Status400BadRequest,
            _ when exception.IsCanceledByClient(httpContext) => ClientClosedRequest,
            BadHttpRequestException badRequest => badRequest.StatusCode,
            _ => StatusCodes.Status500InternalServerError
        };
    }
}
