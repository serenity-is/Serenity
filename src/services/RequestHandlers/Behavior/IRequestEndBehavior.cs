namespace Serenity.Services;

/// <summary>
/// This is an extension for save, delete and undelete behaviors that should be called when the handler ends, whatever the
/// reason. It is useful for behaviors that keep something about a handler while it runs, e.g. in the unit of work.
/// </summary>
/// <remarks>
/// It is called once for a request, after all other methods of the behaviors, also if there is nothing to do, e.g. as the
/// record was already deleted. Unlike <see cref="ISaveExceptionBehavior"/> and the similar ones, which are only called for an
/// error of the SQL command, it is called for errors of any step, e.g. of a validation or of another behavior. It should
/// not throw, as that hides the original exception.
/// </remarks>
public interface IRequestEndBehavior
{
    /// <summary>Called when a handler ends</summary>
    /// <param name="handler">The <see cref="ISaveRequestHandler"/>, <see cref="IDeleteRequestHandler"/> or
    /// <see cref="IUndeleteRequestHandler"/></param>
    /// <param name="succeeded">Whether the request is processed without an exception</param>
    void OnRequestEnd(object handler, bool succeeded);
}
