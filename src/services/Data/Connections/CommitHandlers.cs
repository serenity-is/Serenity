using System.Runtime.ExceptionServices;

namespace Serenity.Data;

/// <summary>
/// Calls the handlers that follow a commit.
/// </summary>
internal static class CommitHandlers
{
    /// <summary>
    /// Calls all the handlers, even if some of them throw, as what they follow is already saved, and then throws the
    /// first exception again.
    /// </summary>
    /// <param name="handlers">The handlers.</param>
    /// <param name="error">An earlier exception, which is thrown again after the handlers are called.</param>
    public static void InvokeAll(Action? handlers, Exception? error = null)
    {
        if (handlers is not null)
        {
            foreach (var handler in Delegate.EnumerateInvocationList(handlers))
            {
                try
                {
                    handler();
                }
                catch (Exception ex)
                {
                    error ??= ex;
                }
            }
        }

        if (error is not null)
            ExceptionDispatchInfo.Throw(error);
    }
}
