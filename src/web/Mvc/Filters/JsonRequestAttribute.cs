using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Net.Http.Headers;
using System.IO;
using System.Text.Json;

namespace Serenity.Services;

/// <summary>
/// An action filter for methods that accept JSON content via their
/// "request" arguments.
/// </summary>
public class JsonRequestAttribute : ActionFilterAttribute
{
    /// <summary>
    /// Initializes a new instance of the <see cref="JsonRequestAttribute"/> class.
    /// </summary>
    public JsonRequestAttribute()
    {
        ParamName = "request";
    }

    /// <inheritdoc/>
    public override async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var request = context.HttpContext.Request;
        string method = request.Method ?? "";
        var prms = context.ActionDescriptor
            .Parameters
            .Where(x => !x.ParameterType.IsInterface);

        if (!prms.Any() || string.IsNullOrEmpty(ParamName))
        {
            await next();
            return;
        }

        if (prms.Count() != 1)
        {
            prms = prms.Where(x => x.Name == ParamName);

            if (prms.Count() != 1)
                throw new ArgumentOutOfRangeException(string.Format(CultureInfo.CurrentCulture,
                    "Method {0} has {1} parameters. [JsonRequest] requires an action method with only one parameter," + 
                    "or a parameter with name '{2}'!",
                        ((ControllerActionDescriptor)context.ActionDescriptor).ActionName, 
                        context.ActionDescriptor.Parameters.Count,
                        ParamName));
        }

        var prm = prms.Single();

        if (method.Equals("POST", StringComparison.OrdinalIgnoreCase) ||
            method.Equals("PUT", StringComparison.OrdinalIgnoreCase))
        {
            if (request.HasJsonContent())
            {
                if (request.Body.CanSeek)
                    request.Body.Seek(0, SeekOrigin.Begin);

                if (GetEncoding(request) is not Encoding encoding)
                {
                    context.Result = UnsupportedMediaType();
                    return;
                }

                try
                {
                    context.ActionArguments[prm.Name] = await DeserializeBodyAsync(request.Body, encoding, prm.ParameterType);
                }
                catch (JsonException ex)
                {
                    throw InvalidRequest(ex);
                }
            }
            else 
            {
                var req = FromFormOrQuery(request, prm.Name);
                if (req != null)
                    context.ActionArguments[prm.Name] = Deserialize(req, prm.ParameterType);
                else if (!request.HasFormContentType &&
                    (!context.ActionArguments.TryGetValue(prm.Name, out var argument) || argument is null) &&
                    request.HasBody())
                {
                    context.Result = UnsupportedMediaType();
                    return;
                }
            }
        }
        else if (AllowGet && 
            method.Equals("GET", StringComparison.OrdinalIgnoreCase))
        {
            var req = FromFormOrQuery(request, prm.Name);
            if (req != null)
                context.ActionArguments[prm.Name] = Deserialize(req, prm.ParameterType);
        }

        await next();
    }

    private static object? Deserialize(string json, Type type)
    {
        try
        {
            return JsonSerializer.Deserialize(json, type, JSON.Defaults.Strict);
        }
        catch (JsonException ex)
        {
            throw InvalidRequest(ex);
        }
    }

    private static async Task<object?> DeserializeBodyAsync(Stream body, Encoding encoding, Type type)
    {
        if (encoding.CodePage == Encoding.UTF8.CodePage)
            return await JsonSerializer.DeserializeAsync(body, type, JSON.Defaults.Strict);

        using var sr = new StreamReader(body, encoding);
        return JsonSerializer.Deserialize(await sr.ReadToEndAsync(), type, JSON.Defaults.Strict);
    }

    /// <summary>
    /// Gets the encoding of the body, or <c>null</c> if it is not known, or the body is compressed.
    /// </summary>
    private static Encoding? GetEncoding(HttpRequest request)
    {
        // older versions only looked for the character set in this header
        var contentEncoding = request.Headers.ContentEncoding.ToString();
        if (!string.IsNullOrEmpty(contentEncoding) &&
            !string.Equals(contentEncoding, "identity", StringComparison.OrdinalIgnoreCase))
            return TryGetEncoding(contentEncoding);

        var charset = MediaTypeHeaderValue.TryParse(request.ContentType, out var mediaType) ?
            HeaderUtilities.RemoveQuotes(mediaType.Charset).ToString() : null;

        // JSON is always UTF-8 in practice, also when the name is wrong, e.g. utf8 without the dash
        return string.IsNullOrEmpty(charset) ? Encoding.UTF8 : TryGetEncoding(charset) ?? Encoding.UTF8;
    }

    private static Encoding? TryGetEncoding(string charset)
    {
        try
        {
            return Encoding.GetEncoding(charset);
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException)
        {
            return null;
        }
    }

    // the message has names of types and properties, so users only see it in the development environment
    private static ValidationError InvalidRequest(JsonException exception)
    {
        return new ValidationError("BadRequest", null, "The request is not valid. " + exception.Message, innerException: exception)
        {
            IsSensitiveMessage = true
        };
    }

    private static ResultWithStatus<ServiceResponse> UnsupportedMediaType()
    {
        return new ResultWithStatus<ServiceResponse>(StatusCodes.Status415UnsupportedMediaType, new ServiceResponse
        {
            Error = new ServiceError
            {
                Code = "UnsupportedMediaType",
                Message = "The content type of the request is not supported, please use application/json."
            }
        });
    }

    private string? FromFormOrQuery(HttpRequest request, string name)
    {
        var allowForm = AllowForm && request.HasFormContentType;
        var allowQuery = AllowQuery;
        if (!allowForm && !allowQuery)
            return null;

        foreach (var key in new[] { name, ParamName, "request" }.Distinct())
        {
            if (string.IsNullOrEmpty(key))
                continue;

            if (allowForm && request.Form.ContainsKey(key))
                return request.Form[key];

            if (allowQuery && request.Query.ContainsKey(key))
                return request.Query[key];
        }

        return null;
    }

    /// <summary>
    /// Gets or sets the parameter name for the <c>request</c> argument.
    /// </summary>
    public string ParamName { get; set; }

    private bool? allowGet;

    /// <summary>
    /// Gets or sets whether to allow this filter for GET requests.
    /// </summary>
    public bool AllowGet
    {
        get => allowGet ?? DefaultAllowGet;
        set => allowGet = value;
    }

    private bool? allowQuery;

    /// <summary>
    /// Gets or sets whether to allow getting the JSON body from the query string.
    /// </summary>
    public bool AllowQuery
    {
        get => allowQuery ?? DefaultAllowQuery;
        set => allowQuery = value;
    }

    private bool? allowForm;

    /// <summary>
    /// Gets or sets whether to allow getting the JSON body from the posted form.
    /// </summary>
    public bool AllowForm
    {
        get => allowForm ?? DefaultAllowForm;
        set => allowForm = value;
    }

    /// <summary>
    /// The default for <see cref="AllowGet"/>, which is <c>true</c>.
    /// </summary>
    public static bool DefaultAllowGet { get; set; } = true;

    /// <summary>
    /// The default for <see cref="AllowQuery"/>, which is <c>true</c>.
    /// </summary>
    public static bool DefaultAllowQuery { get; set; } = true;

    /// <summary>
    /// The default for <see cref="AllowForm"/>, which is <c>true</c>.
    /// </summary>
    public static bool DefaultAllowForm { get; set; } = true;
}

/// <summary>
/// Obsolete version of <see cref="JsonRequestAttribute"/> attribute.
/// </summary>
[Obsolete("Prefer [JsonRequestAttribute]")]
public class JsonFilter : JsonRequestAttribute
{
}