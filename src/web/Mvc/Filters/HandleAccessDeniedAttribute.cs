using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Web;

/// <summary>
/// Answers a request of a page or a file with the status 403 and the message of the error, instead of the status 500 of
/// an unexpected error, when its action finds out that the user lacks a permission, e.g. as it depends on the record or
/// the report that is asked for. The other errors are left as they are.
/// </summary>
/// <remarks>
/// Use <see cref="PageAuthorizeAttribute"/> for a permission that is known before the action. A service endpoint does not
/// need this attribute, as it returns its errors in its response.
/// </remarks>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public class HandleAccessDeniedAttribute : ExceptionFilterAttribute
{
    /// <inheritdoc/>
    public override void OnException(ExceptionContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        if (context.ExceptionHandled || !IsAccessDenied(context.Exception))
            return;

        context.Result = new ContentResult
        {
            StatusCode = StatusCodes.Status403Forbidden,
            ContentType = "text/plain; charset=utf-8",
            Content = context.HttpContext.RequestServices?.GetService<ITextLocalizer>() is { } localizer ?
                CoreTexts.Authorization.AccessDenied.ToString(localizer) : context.Exception.Message
        };
        context.ExceptionHandled = true;
    }

    /// <summary>Whether an error is the one of a user who lacks a permission.</summary>
    /// <param name="exception">The error.</param>
    public static bool IsAccessDenied(Exception? exception) =>
        exception is ValidationError { ErrorCode: "AccessDenied" };
}
