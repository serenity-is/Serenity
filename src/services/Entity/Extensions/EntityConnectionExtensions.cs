namespace Serenity.Data;

/// <summary>
/// Contains extension methods to perform entity CRUD operations directly on connections.
/// Please note that all these methods operate on a low level, and none of them call 
/// service behaviors or performs service validations.
/// </summary>
public static class EntityConnectionExtensions
{
    /// <summary>
    /// Finds an entity by its ID value. This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <returns>Entity with the given ID.</returns>
    /// <exception cref="ValidationError">Record with the specified ID is not found.</exception>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception>
    public static TRow ById<TRow>(this IDbConnection connection, object id)
        where TRow : class, IRow, IIdRow, new()
    {
        var row = TryById<TRow>(connection, id) ?? throw new ValidationError("RecordNotFound", string.Format("Can't locate '{0}' record with ID {1}!", new TRow().Table, id));
        return row;
    }

    /// <summary>
    /// Tries to finds an entity by its ID value. This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <returns>Entity with the given ID, or null if not found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception>
    public static TRow? TryById<TRow>(this IDbConnection connection, object id)
        where TRow : class, IRow, IIdRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
            .SelectTableFields()
            .Where(row.GetIdField() == new ValueCriteria(id));

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), id, query, ByIdOrSingle: true)) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (query.GetSingle(connection))
            return row;

        return null;
    }

    /// <summary>
    /// Finds an entity by its ID value. This method does not select any fields
    /// by default and allows you to edit the query to select fields you want.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="editQuery">Callback to edit the query.</param>
    /// <returns>Entity with the given ID.</returns>
    /// <exception cref="ValidationError">Record with the specified ID is not found.</exception>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception>
    public static TRow ById<TRow>(this IDbConnection connection, object id, Action<SqlQuery> editQuery)
        where TRow : class, IRow, IIdRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = TryById<TRow>(connection, id, editQuery) 
            ?? throw new ValidationError("RecordNotFound", string.Format(
                "Can't locate '{0}' record with ID {1}!", new TRow().Table, id));
        return row;
    }

    /// <summary>
    /// Tries to find an entity by its ID value. This method does not select any fields
    /// by default and allows you to edit the query to select fields you want.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="editQuery">Callback to edit the query.</param>
    /// <returns>Entity with the given ID, or null if not found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception> 
    public static TRow? TryById<TRow>(this IDbConnection connection, object id, Action<SqlQuery> editQuery)
        where TRow : class, IRow, IIdRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
            .Where(row.GetIdField() == new ValueCriteria(id));

        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), id, query, ByIdOrSingle: true)) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (query.GetSingle(connection))
            return row;

        return null;
    }

    /// <summary>
    /// Asynchronously finds an entity by its ID value. This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the entity with the given ID.</returns>
    /// <exception cref="ValidationError">Record with the specified ID is not found.</exception>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception>
    public static async Task<TRow> ByIdAsync<TRow>(this IDbConnection connection, object id, CancellationToken cancellationToken = default)
        where TRow : class, IRow, IIdRow, new()
    {
        var row = await TryByIdAsync<TRow>(connection, id, cancellationToken).ConfigureAwait(false)
            ?? throw new ValidationError("RecordNotFound", string.Format("Can't locate '{0}' record with ID {1}!", new TRow().Table, id));
        return row;
    }

    /// <summary>
    /// Asynchronously tries to find an entity by its ID value. This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the entity with the given ID, or null if not found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception>
    public static async Task<TRow?> TryByIdAsync<TRow>(this IDbConnection connection, object id, CancellationToken cancellationToken = default)
        where TRow : class, IRow, IIdRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .SelectTableFields()
            .Where(row.GetIdField() == new ValueCriteria(id));

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), id, query, ByIdOrSingle: true)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (await query.GetSingleAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            return row;

        return null;
    }

    /// <summary>
    /// Asynchronously finds an entity by its ID value. This method does not select any fields
    /// by default and allows you to edit the query to select fields you want.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="editQuery">Callback to edit the query.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the entity with the given ID.</returns>
    /// <exception cref="ValidationError">Record with the specified ID is not found.</exception>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception>
    public static async Task<TRow> ByIdAsync<TRow>(this IDbConnection connection, object id, Action<SqlQuery> editQuery, CancellationToken cancellationToken = default)
        where TRow : class, IRow, IIdRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = await TryByIdAsync<TRow>(connection, id, editQuery, cancellationToken).ConfigureAwait(false)
            ?? throw new ValidationError("RecordNotFound", string.Format(
                "Can't locate '{0}' record with ID {1}!", new TRow().Table, id));
        return row;
    }

    /// <summary>
    /// Asynchronously tries to find an entity by its ID value. This method does not select any fields
    /// by default and allows you to edit the query to select fields you want.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="editQuery">Callback to edit the query.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the entity with the given ID, or null if not found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records with the ID found.</exception>
    public static async Task<TRow?> TryByIdAsync<TRow>(this IDbConnection connection, object id, Action<SqlQuery> editQuery, CancellationToken cancellationToken = default)
        where TRow : class, IRow, IIdRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
            .Where(row.GetIdField() == new ValueCriteria(id));

        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), id, query, ByIdOrSingle: true)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (await query.GetSingleAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            return row;

        return null;
    }

    /// <summary>
    /// Finds a single entity matching the specified criteria.
    /// This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <returns>The single entity matching the specified criteria.</returns>
    /// <exception cref="ValidationError">No matching records found.</exception>
    /// <exception cref="InvalidOperationException">Multiple records matching the specified criteria.</exception>
    public static TRow Single<TRow>(this IDbConnection connection, ICriteria where)
        where TRow : class, IRow, new()
    {
        var row = TrySingle<TRow>(connection, where) ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Tries to find a single entity matching the specified criteria. 
    /// This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <returns>The single entity matching the specified criteria, or null if no matching record is found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records matching the criteria found.</exception>
    public static TRow? TrySingle<TRow>(this IDbConnection connection, ICriteria? where)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .SelectTableFields()
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: true)) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (query.GetSingle(connection))
            return row;

        return null;
    }

    /// <summary>
    /// Finds a single entity, allowing caller to edit the criteria
    /// and set of fields to load through a editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The callback to edit query.</param>
    /// <returns>Single entity matching the criteria set by editQuery.</returns>
    /// <exception cref="ValidationError">No records matching the specified criteria.</exception>
    /// <exception cref="InvalidOperationException">Multiple records matching the specified criteria.</exception>
    public static TRow Single<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = TrySingle<TRow>(connection, editQuery) ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Tries to find a single entity, allowing caller to edit the criteria
    /// and set of fields to load through a editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query.</param>
    /// <returns>Single entity matching the criteria set by editQuery, or null if not found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records matching the specified criteria.</exception>
    public static TRow? TrySingle<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row);

        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: true)) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (query.GetSingle(connection))
            return row;

        return null;
    }

    /// <summary>
    /// Asynchronously finds a single entity matching the specified criteria.
    /// This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the single entity matching the specified criteria.</returns>
    /// <exception cref="ValidationError">No matching records found.</exception>
    /// <exception cref="InvalidOperationException">Multiple records matching the specified criteria.</exception>
    public static async Task<TRow> SingleAsync<TRow>(this IDbConnection connection, ICriteria? where, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        var row = await TrySingleAsync<TRow>(connection, where, cancellationToken).ConfigureAwait(false)
            ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Asynchronously tries to find a single entity matching the specified criteria. 
    /// This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the single entity matching the specified criteria, or null if no matching record is found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records matching the criteria found.</exception>
    public static async Task<TRow?> TrySingleAsync<TRow>(this IDbConnection connection, ICriteria? where, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .SelectTableFields()
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: true)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (await query.GetSingleAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            return row;

        return null;
    }

    /// <summary>
    /// Asynchronously finds a single entity, allowing caller to edit the criteria
    /// and set of fields to load through a editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The callback to edit query.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the single entity matching the criteria set by editQuery.</returns>
    /// <exception cref="ValidationError">No records matching the specified criteria.</exception>
    /// <exception cref="InvalidOperationException">Multiple records matching the specified criteria.</exception>
    public static async Task<TRow> SingleAsync<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = await TrySingleAsync<TRow>(connection, editQuery, cancellationToken).ConfigureAwait(false)
            ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Asynchronously tries to find a single entity, allowing caller to edit the criteria
    /// and set of fields to load through a editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the single entity matching the criteria set by editQuery, or null if not found.</returns>
    /// <exception cref="InvalidOperationException">Multiple records matching the specified criteria.</exception>
    public static async Task<TRow?> TrySingleAsync<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row);

        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: true)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (await query.GetSingleAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            return row;

        return null;
    }

    /// <summary>
    /// Finds first entity matching a where criteria.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <returns>First entity matching the where criteria.</returns>
    /// <exception cref="ValidationError">No records matching the specified criteria.</exception>
    public static TRow First<TRow>(this IDbConnection connection, ICriteria? where)
        where TRow : class, IRow, new()
    {
        var row = TryFirst<TRow>(connection, where) ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Tries to find first entity matching a where criteria.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <returns>First entity matching the where criteria, or null if not found.</returns>
    public static TRow? TryFirst<TRow>(this IDbConnection connection, ICriteria? where)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .SelectTableFields()
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: false)) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (query.TakeOne(connection).GetFirst(connection))
            return row;

        return null;
    }

    /// <summary>
    /// Finds first entity, allowing the caller to set criteria and fields to select 
    /// through an editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query callback.</param>
    /// <returns>First entity matching the criteria.</returns>
    /// <exception cref="ValidationError">No records matching the specified criteria.</exception>
    public static TRow First<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = TryFirst<TRow>(connection, editQuery) ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Tries to finds first entity, allowing the caller to set criteria and fields to select 
    /// through an editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query callback.</param>
    /// <returns>First entity matching the criteria, or null if not found.</returns>
    public static TRow? TryFirst<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row);

        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: false)) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (query.TakeOne(connection).GetFirst(connection))
            return row;

        return null;
    }

    /// <summary>
    /// Asynchronously finds first entity matching a where criteria.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the first entity matching the where criteria.</returns>
    /// <exception cref="ValidationError">No records matching the specified criteria.</exception>
    public static async Task<TRow?> FirstAsync<TRow>(this IDbConnection connection, ICriteria? where, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        var row = await TryFirstAsync<TRow>(connection, where, cancellationToken).ConfigureAwait(false)
            ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Asynchronously tries to find first entity matching a where criteria.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the first entity matching the where criteria, or null if not found.</returns>
    public static async Task<TRow?> TryFirstAsync<TRow>(this IDbConnection connection, ICriteria? where, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .SelectTableFields()
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (await query.TakeOne(connection).GetFirstAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            return row;

        return null;
    }

    /// <summary>
    /// Asynchronously finds first entity, allowing the caller to set criteria and fields to select 
    /// through an editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query callback.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the first entity matching the criteria.</returns>
    /// <exception cref="ValidationError">No records matching the specified criteria.</exception>
    public static async Task<TRow> FirstAsync<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = await TryFirstAsync<TRow>(connection, editQuery, cancellationToken).ConfigureAwait(false)
            ?? throw new ValidationError("RecordNotFound", "Query returned no results!");
        return row;
    }

    /// <summary>
    /// Asynchronously tries to find first entity, allowing the caller to set criteria and fields to select 
    /// through an editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query callback.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the first entity matching the criteria, or null if not found.</returns>
    public static async Task<TRow?> TryFirstAsync<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row);

        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (TRow)intres.Value;

        if (await query.TakeOne(connection).GetFirstAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            return row;

        return null;
    }

    /// <summary>
    /// Gets count of all records.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <returns>Number of records in the table.</returns>
    public static int Count<TRow>(this IDbConnection connection)
        where TRow : class, IRow, new()
    {
        return connection.Count<TRow>(null);
    }

    /// <summary>
    /// Gets count of records matching a specified criteria.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <returns>Number of records matching the specified criteria.</returns>
    public static int Count<TRow>(this IDbConnection connection, ICriteria? where)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
            .Select(Sql.Count())
            .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.ListRows(new InterceptListRowsArgs(typeof(TRow), query, CountOnly: true)) is { HasValue: true } intres)
            return intres.Value?.Count ?? 0;

        return Convert.ToInt32(SqlHelper.ExecuteScalar(connection, query));
    }

    /// <summary>
    /// Asynchronously gets count of all records.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the number of records in the table.</returns>
    public static Task<int> CountAsync<TRow>(this IDbConnection connection, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        return connection.CountAsync<TRow>(null, cancellationToken);
    }

    /// <summary>
    /// Asynchronously gets count of records matching a specified criteria.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the number of records matching the specified criteria.</returns>
    public static async Task<int> CountAsync<TRow>(this IDbConnection connection, ICriteria? where, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
            .Select(Sql.Count())
            .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.ListRowsAsync(new InterceptListRowsArgs(typeof(TRow), query, CountOnly: true)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return intres.Value?.Count ?? 0;

        return Convert.ToInt32(await SqlHelper.ExecuteScalarAsync(connection, query,
            cancellationToken: cancellationToken).ConfigureAwait(false));
    }

    /// <summary>
    /// Checks if the record with specified ID exists.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <returns>True if the record exists.</returns>
    public static bool ExistsById<TRow>(this IDbConnection connection, object id)
        where TRow : class, IRow, IIdRow, new()
    {
        var row = new TRow();
        var query = new SqlQuery()
                .From(row)
                .Select("1")
            .Where(row.GetIdField() == new ValueCriteria(id));

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), id, query, ByIdOrSingle: false)) is { HasValue: true } intres)
            return intres.Value != null;

        return query.TakeOne(connection).Exists(connection);
    }

    /// <summary>
    /// Asynchronously checks if the record with specified ID exists.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is true if the record exists.</returns>
    public static async Task<bool> ExistsByIdAsync<TRow>(this IDbConnection connection, object id, CancellationToken cancellationToken = default)
        where TRow : class, IRow, IIdRow, new()
    {
        var row = new TRow();
        var query = new SqlQuery()
                .From(row)
                .Select("1")
            .Where(row.GetIdField() == new ValueCriteria(id));

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), id, query, ByIdOrSingle: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return intres.Value != null;

        return await query.TakeOne(connection).ExistsAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Checks if record matching specified criteria exists.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <returns>True if a record matching the criteria exists.</returns>
    public static bool Exists<TRow>(this IDbConnection connection, ICriteria? where)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .Select("1")
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.FindRow(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: false)) is { HasValue: true } intres)
            return intres.Value != null;

        return query.TakeOne(connection).Exists(connection);
    }

    /// <summary>
    /// Asynchronously checks if record matching specified criteria exists.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is true if a record matching the criteria exists.</returns>
    public static async Task<bool> ExistsAsync<TRow>(this IDbConnection connection, ICriteria? where, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .Select("1")
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.FindRowAsync(new InterceptFindRowArgs(typeof(TRow), default, query, ByIdOrSingle: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return intres.Value != null;

        return await query.TakeOne(connection).ExistsAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Lists all records. This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <returns>All records.</returns>
    public static List<TRow> List<TRow>(this IDbConnection connection)
        where TRow : class, IRow, new()
    {
        return connection.List<TRow>((Criteria?)null);
    }

    /// <summary>
    /// Lists the records matching specified where criteria.
    /// This method selects only the table fields, and no foreign / calculated fields. 
    /// Use other overloads if you want to select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <returns>Records matching the specified criteria.</returns>
    public static List<TRow> List<TRow>(this IDbConnection connection, ICriteria? where)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .SelectTableFields()
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.ListRows(new InterceptListRowsArgs(typeof(TRow), query, CountOnly: false)) is { HasValue: true } intres)
            return (List<TRow>)intres.Value;

        return query.List(connection, row);
    }

    /// <summary>
    /// Lists the records, allowing the caller to specify criteria and 
    /// set of fields to select through an editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query callback.</param>
    /// <returns>List of records matching the edited query.</returns>
    public static List<TRow> List<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row);
        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.ListRows(new InterceptListRowsArgs(typeof(TRow), query, CountOnly: false)) is { HasValue: true } intres)
            return (List<TRow>)intres.Value;

        return query.List(connection, row);
    }

    /// <summary>
    /// Asynchronously lists all records. This method selects only the table fields,
    /// and no foreign / calculated fields. Use other overloads if you want to 
    /// select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is all records.</returns>
    public static Task<List<TRow>> ListAsync<TRow>(this IDbConnection connection, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        return connection.ListAsync<TRow>((Criteria?)null, cancellationToken);
    }

    /// <summary>
    /// Asynchronously lists the records matching specified where criteria.
    /// This method selects only the table fields, and no foreign / calculated fields. 
    /// Use other overloads if you want to select different set of fields.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="where">The where criteria.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the records matching the specified criteria.</returns>
    public static async Task<List<TRow>> ListAsync<TRow>(this IDbConnection connection, ICriteria? where, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row)
                .SelectTableFields()
                .Where(where);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.ListRowsAsync(new InterceptListRowsArgs(typeof(TRow), query, CountOnly: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (List<TRow>)intres.Value;

        return await query.ListAsync(connection, row, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Asynchronously lists the records, allowing the caller to specify criteria and 
    /// set of fields to select through an editQuery callback.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="editQuery">The edit query callback.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the list of records matching the edited query.</returns>
    public static async Task<List<TRow>> ListAsync<TRow>(this IDbConnection connection, Action<SqlQuery> editQuery, CancellationToken cancellationToken = default)
        where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(editQuery);
        var row = new TRow() { TrackWithChecks = true };
        var query = new SqlQuery().From(row);
        editQuery(query);

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.ListRowsAsync(new InterceptListRowsArgs(typeof(TRow), query, CountOnly: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (List<TRow>)intres.Value;

        return await query.ListAsync(connection, row, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Inserts the specified entity. Note that this operates at a low level,
    /// it does not perform any validation or permission check, and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="row">The row.</param>
    public static void Insert<TRow>(this IDbConnection connection, TRow row)
        where TRow : IRow
    {
        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.ManipulateRow(new InterceptManipulateRowArgs(typeof(TRow), default, row, ExpectedRows.Ignore, GetNewId: false)) is { HasValue: true })
            return;

        ToSqlInsert(row).Execute(connection);
    }

    /// <summary>
    /// Asynchronously inserts the specified entity. Note that this operates at a low level,
    /// it does not perform any validation or permission check, and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="row">The row.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task that represents the asynchronous operation.</returns>
    public static async Task InsertAsync<TRow>(this IDbConnection connection, TRow row, CancellationToken cancellationToken = default)
        where TRow : IRow
    {
        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.ManipulateRowAsync(new InterceptManipulateRowArgs(typeof(TRow), default, row, ExpectedRows.Ignore, GetNewId: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true })
            return;

        await ToSqlInsert(row).ExecuteAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Inserts the specified entity and returns the ID of record inserted.
    /// Only works for identity columns of integer type. Note that this operates at a low level,
    /// it does not perform any validation or permission check and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="row">The row.</param>
    /// <returns>The ID of the record inserted.</returns>
    public static long? InsertAndGetID<TRow>(this IDbConnection connection, TRow row)
        where TRow: IRow
    {
        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.ManipulateRow(new InterceptManipulateRowArgs(typeof(TRow), default, row, ExpectedRows.Ignore, GetNewId: true)) is { HasValue: true } intres)
            return intres.Value;

        return ToSqlInsert(row).ExecuteAndGetID(connection);
    }

    /// <summary>
    /// Asynchronously inserts the specified entity and returns the ID of record inserted.
    /// Only works for identity columns of integer type. Note that this operates at a low level,
    /// it does not perform any validation or permission check and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="row">The row.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the ID of the record inserted.</returns>
    public static async Task<long?> InsertAndGetIDAsync<TRow>(this IDbConnection connection, TRow row, CancellationToken cancellationToken = default)
        where TRow : IRow
    {
        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.ManipulateRowAsync(new InterceptManipulateRowArgs(typeof(TRow), default, row, ExpectedRows.Ignore, GetNewId: true)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return intres.Value;

        return await ToSqlInsert(row).ExecuteAndGetIDAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Updates the entity by its identifier. Note that this operates at a low level,
    /// it does not perform any validation or permission check and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="row">The row.</param>
    /// <param name="expectedRows">The expected number of rows to be updated, by default 1.</param>
    /// <exception cref="InvalidOperationException">ID field of the row has a null value!</exception>
    /// <exception cref="InvalidOperationException">Expected rows and number of updated rows do not match!</exception>
    public static int UpdateById<TRow>(this IDbConnection connection, TRow row, ExpectedRows expectedRows = ExpectedRows.One)
        where TRow : IIdRow
    {
        var idField = row.GetIdField();
        var r = (IRow)(object)row;

        if (idField.IsNull(r))
            throw new InvalidOperationException("ID field of row has null value!");

        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.ManipulateRow(new InterceptManipulateRowArgs(typeof(TRow), idField.AsObject(row), row, expectedRows, GetNewId: false)) is { HasValue: true } intres)
            return (int)intres.Value!;

        return row.ToSqlUpdateById()
            .Execute(connection, expectedRows);
    }

    /// <summary>
    /// Asynchronously updates the entity by its identifier. Note that this operates at a low level,
    /// it does not perform any validation or permission check and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="row">The row.</param>
    /// <param name="expectedRows">The expected number of rows to be updated, by default 1.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the number of updated rows.</returns>
    /// <exception cref="InvalidOperationException">ID field of the row has a null value!</exception>
    /// <exception cref="InvalidOperationException">Expected rows and number of updated rows do not match!</exception>
    public static async Task<int> UpdateByIdAsync<TRow>(this IDbConnection connection, TRow row, ExpectedRows expectedRows = ExpectedRows.One, CancellationToken cancellationToken = default)
        where TRow : IIdRow
    {
        var idField = row.GetIdField();
        var r = (IRow)(object)row;

        if (idField.IsNull(r))
            throw new InvalidOperationException("ID field of row has null value!");

        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.ManipulateRowAsync(new InterceptManipulateRowArgs(typeof(TRow), idField.AsObject(row), row, expectedRows, GetNewId: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (int)intres.Value!;

        return await row.ToSqlUpdateById()
            .ExecuteAsync(connection, expectedRows, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Deletes the entity by its identifier. Note that this operates at a low level,
    /// it does not perform any validation or permission check and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="expectedRows">The expected number of rows to be deleted, 1 by default.</param>
    /// <exception cref="InvalidOperationException">Expected rows and number of deleted rows do not match!</exception>
    /// <returns>Number of deleted rows.</returns>
    public static int DeleteById<TRow>(this IDbConnection connection, object id, ExpectedRows expectedRows = ExpectedRows.One)
        where TRow : class, IRow, IIdRow, new()
    {
        if (connection is IRowOperationInterceptor interceptor &&
            interceptor.ManipulateRow(new InterceptManipulateRowArgs(typeof(TRow), id, null, expectedRows, GetNewId: false)) is { HasValue: true } intres)
            return (int)intres.Value!;

        var row = new TRow();
        return new SqlDelete(row.Table)
            .Where(row.GetIdField() == new ValueCriteria(id))
            .Execute(connection, expectedRows);
    }

    /// <summary>
    /// Asynchronously deletes the entity by its identifier. Note that this operates at a low level,
    /// it does not perform any validation or permission check and does not call service behaviors / handlers.
    /// </summary>
    /// <typeparam name="TRow">The type of the row.</typeparam>
    /// <param name="connection">The connection.</param>
    /// <param name="id">The identifier.</param>
    /// <param name="expectedRows">The expected number of rows to be deleted, 1 by default.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>A task representing the asynchronous operation. The task result is the number of deleted rows.</returns>
    /// <exception cref="InvalidOperationException">Expected rows and number of deleted rows do not match!</exception>
    public static async Task<int> DeleteByIdAsync<TRow>(this IDbConnection connection, object id, ExpectedRows expectedRows = ExpectedRows.One, CancellationToken cancellationToken = default)
        where TRow : class, IRow, IIdRow, new()
    {
        if (connection is IRowOperationInterceptor interceptor &&
            await interceptor.ManipulateRowAsync(new InterceptManipulateRowArgs(typeof(TRow), id, null, expectedRows, GetNewId: false)
                { CancellationToken = cancellationToken, IsAsync = true }).ConfigureAwait(false) is { HasValue: true } intres)
            return (int)intres.Value!;

        var row = new TRow();
        return await new SqlDelete(row.Table)
            .Where(row.GetIdField() == new ValueCriteria(id))
            .ExecuteAsync(connection, expectedRows, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Converts the entity to an SqlInsert object by setting only 
    /// the assigned fields.
    /// </summary>
    /// <param name="row">The row with field values to set in new record (must be in TrackAssignments mode).</param>
    /// <returns>SqlInsert object.</returns>
    /// <exception cref="ArgumentNullException">row is null.</exception>
    public static SqlInsert ToSqlInsert(this IRow row)
    {
        ArgumentNullException.ThrowIfNull(row);

        var insert = new SqlInsert(row.Table);

        insert.Set(row);

        if (row as IIdRow != null)
            insert.IdentityColumn(row.GetIdField().Name);

        return insert;
    }

    /// <summary>
    /// Converts the entity to an SqlUpdate object by ID setting only 
    /// the assigned fields.
    /// </summary>
    /// <param name="row">The row with field values to set in new record (must be in TrackAssignments mode).</param>
    /// <returns>SqlUpdate object.</returns>
    /// <exception cref="ArgumentNullException">row is null.</exception>
    public static SqlUpdate ToSqlUpdateById(this IIdRow row)
    {
        ArgumentNullException.ThrowIfNull(row);

        var update = new SqlUpdate(row.Table);

        var idField = row.GetIdField();
        update.Set(row, idField);
        update.Where(idField == new ValueCriteria(idField.AsSqlValue(row)));

        return update;
    }

    // the database would prepare all of the records otherwise, e.g. sort them. A union is left as it is,
    // as the limit may only apply to one part of it, and so is one that is written for another type of server
    // than the one of the connection, as each of them has its own way to limit the records.
    private static SqlQuery TakeOne(this SqlQuery query, IDbConnection connection)
    {
        return query.Take() == 0 && query.Skip() == 0 && !query.HasUnion && !query.IsFrozen &&
            (connection as IHasDialect)?.Dialect is { } dialect && dialect.ServerType == query.Dialect().ServerType ?
            query.Take(1) : query;
    }
}
