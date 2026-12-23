namespace Serenity.Services;

/// <summary>
/// Represents a ListRequestHandler. Is used with ListBehavior objects.
/// </summary>
[GenericHandlerType(typeof(ListRequestHandler<>))]
public interface IListRequestHandler : IRequestHandler
{
    /// <summary>
    /// Gets the row used for querying / metadata lookup.
    /// </summary>
    IRow Row { get; }

    /// <summary>
    /// Gets the list request.
    /// </summary>
    ListRequest Request { get; }

    /// <summary>
    /// Gets the list response.
    /// </summary>
    IListResponse Response { get; }

    /// <summary>
    /// Gets a state bag that can be used as storage within a request handler context.
    /// </summary>
    IDictionary<string, object?> StateBag { get; }

    /// <summary>
    /// Gets the current connection.
    /// </summary>
    IDbConnection Connection { get; }

    /// <summary>
    /// Gets the current request context.
    /// </summary>
    IRequestContext Context { get; }

    /// <summary>
    /// Returns true if field is allowed to be selected, based on permissions and SelectLevel.Never.
    /// </summary>
    /// <param name="field">Field</param>
    /// <returns>True if field should be selected</returns>
    bool AllowSelectField(Field field);

    /// <summary>
    /// Returns true if the field is allowed to be used in a filter, based on its flags, permissions and SelectLevel.Never.
    /// </summary>
    /// <param name="field">Field</param>
    /// <returns>True if the field can be used in a filter</returns>
    bool AllowFilterField(Field field) => AllowSelectField(field);

    /// <summary>
    /// Returns true if field should be selected based on ColumnSelection flags.
    /// </summary>
    /// <param name="field">Field</param>
    /// <returns>True if field should be selected</returns>
    bool ShouldSelectField(Field field);

    /// <summary>
    /// Use to ignore an equality filter.
    /// </summary>
    /// <param name="field">Field name or property name</param>
    void IgnoreEqualityFilter(string field);

    /// <summary>
    /// Gets the request handler settings, e.g. the default / maximum page size. The default
    /// implementation reads them from an <see cref="IHasHandlerSettings"/> capable request
    /// context, falling back to <see cref="RequestHandlerSettings.Default"/> (no limits).
    /// </summary>
    /// <returns>Request handler settings.</returns>
    RequestHandlerSettings HandlerSettings => (Context as IHasHandlerSettings)?.HandlerSettings ?? RequestHandlerSettings.Default;

    /// <summary>
    /// Gets why the handler is being executed. Handlers and behaviors may check it
    /// to act differently, e.g. when the handler is only executed to build its query.
    /// The default implementation returns <see cref="ListExecutionMode.Normal"/>.
    /// </summary>
    ListExecutionMode ExecutionMode => ListExecutionMode.Normal;
}