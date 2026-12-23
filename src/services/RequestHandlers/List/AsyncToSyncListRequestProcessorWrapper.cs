namespace Serenity.Services;

/// <summary>
/// Wraps an asynchronous <see cref="IListRequestProcessorAsync"/> custom handler and exposes it
/// as a synchronous <see cref="IListRequestProcessor"/>. Used by
/// <see cref="DefaultHandlerFactory"/> when a synchronous list handler is requested for a row
/// that only has an asynchronous custom list handler.
/// </summary>
/// <remarks>This is a bridging adapter that blocks on the wrapped asynchronous
/// handler (sync-over-async). The synchronous interface exposes no
/// <see cref="System.Threading.CancellationToken"/>, so a cancellation token from
/// an asynchronous call site cannot be observed by the wrapped handler. Prefer
/// invoking the asynchronous handler directly whenever a cancellation token is
/// available.</remarks>
/// <typeparam name="TRow">Row type</typeparam>
internal class AsyncToSyncListRequestProcessorWrapper<TRow>(IListRequestProcessorAsync handler) : IListRequestProcessor, IListRequestProcessorWrapper,
    IListHandler<TRow>
    where TRow : class, IRow, IIdRow, new()
{
    private readonly IListRequestProcessorAsync handler = handler ??
        throw new ArgumentNullException(nameof(handler));

    /// <summary>
    /// Gets the wrapped asynchronous handler.
    /// </summary>
    public IListRequestProcessorAsync WrappedHandler => handler;

    /// <inheritdoc/>
    public IListResponse Process(IDbConnection connection, ListRequest request)
    {
        return handler.ProcessAsync(connection, request).GetAwaiter().GetResult();
    }

    /// <inheritdoc/>
    public ListResponse<TRow> List(IDbConnection connection, ListRequest request)
    {
        return (ListResponse<TRow>)Process(connection, request);
    }

    IListRequestHandler IListRequestProcessorWrapper.WrappedHandler => handler;
    IRow IListRequestHandler.Row => handler.Row;
    ListRequest IListRequestHandler.Request => handler.Request;
    IListResponse IListRequestHandler.Response => handler.Response;
    IDictionary<string, object?> IListRequestHandler.StateBag => handler.StateBag;
    IDbConnection IListRequestHandler.Connection => handler.Connection;
    IRequestContext IListRequestHandler.Context => handler.Context;
    bool IListRequestHandler.AllowSelectField(Field field) => handler.AllowSelectField(field);
    bool IListRequestHandler.AllowFilterField(Field field) => handler.AllowFilterField(field);
    bool IListRequestHandler.ShouldSelectField(Field field) => handler.ShouldSelectField(field);
    void IListRequestHandler.IgnoreEqualityFilter(string field) => handler.IgnoreEqualityFilter(field);
    ListExecutionMode IListRequestHandler.ExecutionMode => handler.ExecutionMode;
}
