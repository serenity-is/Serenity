using System.Collections;

namespace Serenity.Services;

/// <summary>
/// Behavior class that handles <see cref="LinkingSetRelationAttribute"/>.
/// </summary>
/// <remarks>
/// Initializes a new instance of the class.
/// </remarks>
/// <remarks>
/// Saving or deleting the linking set invokes the nested save/delete handler once per item
/// (an N+1 pattern). This is intentional, so the full handler pipeline (behaviors, audit,
/// concurrency version checks, unique constraints, cascades and cache invalidation) applies
/// to every link row. Batching these into a single statement would bypass that pipeline and
/// change the semantics, so it is not done. Callers with very large item sets should be
/// aware of the resulting number of round trips.
/// </remarks>
/// <param name="handlerFactory">Default handler factory</param>
/// <exception cref="ArgumentNullException"><paramref name="handlerFactory"/> is <c>null</c>.</exception>
public class LinkingSetRelationBehavior(IDefaultHandlerFactory handlerFactory) : BaseSaveDeleteBehaviorAsync,
    ISaveBehaviorSync, IDeleteBehaviorSync, IRetrieveBehaviorSync, IRetrieveBehaviorAsync,
    IListBehaviorSync, IListBehaviorAsync, IFieldBehavior, IImplicitBehavior
{
    /// <inheritdoc/>
    public Field? Target { get; set; }

    private readonly IDefaultHandlerFactory handlerFactory = handlerFactory ?? throw new ArgumentNullException(nameof(handlerFactory));
    private LinkingSetRelationAttribute attr = null!;
    private Type rowType = null!;
    private Field thisKeyField = null!;
    private Criteria thisKeyCriteria = null!;
    private Field itemKeyField = null!;
    private Field filterField = null!;
    private object? filterValue = null!;
    private BaseCriteria filterCriteria = null!;
    private BaseCriteria queryCriteria = null!;
    private Func<IRow> rowFactory = null!;
    private Func<IList> listFactory = null!;

    private const int BatchSize = 1000;

    /// <inheritdoc/>
    public bool ActivateFor(IRow row)
    {
        if (Target is null)
            return false;

        if (Target.GetAttribute<LinkingSetRelationAttribute>() is not {} attr)
            return false;

        this.attr = attr;

        if (row is not IIdRow)
        {
            throw new ArgumentException(string.Format("Field '{0}' in row type '{1}' has a [LinkingSetRelation] attribute " +
                "but it doesn't implement IIdRow!",
                Target.PublicName, row.GetType().FullName));
        }

        var listType = Target.ValueType;
        if (!listType.IsGenericType ||
            listType.GetGenericTypeDefinition() != typeof(List<>))
        {
            throw new ArgumentException(string.Format("Field '{0}' in row type '{1}' has a [LinkingSetRelation] attribute " +
                "but its property type is not a generic List (e.g. List<int>)!",
                Target.PublicName, row.GetType().FullName));
        }

        rowType = attr.RowType;
        if (rowType.IsAbstract ||
            !typeof(IRow).IsAssignableFrom(rowType) ||
            rowType.IsInterface)
        {
            throw new ArgumentException(string.Format(
                "Field '{0}' in row type '{1}' has a LinkingSetRelationBehavior " +
                "but specified row type is not valid row class!",
                    Target.PublicName, row.GetType().FullName));
        }

        if (!typeof(IIdRow).IsAssignableFrom(rowType))
        {
            throw new ArgumentException(string.Format(
                "Field '{0}' in row type '{1}' has a LinkingSetRelationBehavior " +
                "but specified row type doesn't implement IIdRow!",
                    Target.PublicName, row.GetType().FullName));
        }

        listFactory = () => (IList)Activator.CreateInstance(listType)!;
        rowFactory = () => (IRow)Activator.CreateInstance(rowType)!;

        var detailRow = rowFactory();

        thisKeyField = detailRow.FindFieldByPropertyOrFieldName(attr.ThisKey) ??
            throw new ArgumentException(string.Format("Field '{0}' doesn't exist in row of type '{1}'." +
                "This field is specified for a linking set relation in field '{2}' of row type '{3}'.",
                attr.ThisKey, detailRow.GetType().FullName,
                Target.PublicName, row.GetType().FullName));
        thisKeyCriteria = new Criteria(thisKeyField.PublicName);

        itemKeyField = detailRow.FindFieldByPropertyOrFieldName(attr.ItemKey) ?? 
            throw new ArgumentException(string.Format("Field '{0}' doesn't exist in row of type '{1}'." +
                "This field is specified for a linking set relation in field '{2}' of row type '{3}'.",
                attr.ItemKey, detailRow.GetType().FullName,
                Target.PublicName, row.GetType().FullName));
        if (!string.IsNullOrEmpty(attr.FilterField))
        {
            filterField = detailRow.FindFieldByPropertyOrFieldName(attr.FilterField) ?? 
                throw new ArgumentException(string.Format("Field '{0}' doesn't exist in row of type '{1}'." +
                    "This field is specified for a linking set relation as FilterField in field '{2}' of row type '{3}'.",
                    attr.FilterField, detailRow.GetType().FullName,
                    Target.PublicName, row.GetType().FullName));
            filterCriteria = new Criteria(filterField.PublicName);
            filterValue = filterField.ConvertValue(attr.FilterValue, CultureInfo.InvariantCulture);
            if (filterValue == null)
            {
                filterCriteria = filterCriteria.IsNull();
                queryCriteria = filterField.IsNull();
            }
            else
            {
                filterCriteria = filterCriteria == new ValueCriteria(filterValue);
                queryCriteria = filterField == new ValueCriteria(filterValue);
            }
        }

        queryCriteria &= ServiceQueryHelper.GetNotDeletedCriteria(detailRow);

        return true;
    }

    /// <inheritdoc/>
    public virtual void OnPrepareQuery(IListRequestHandler handler, SqlQuery query)
    {
        if (Target is null ||
            handler.Request.EqualityFilter == null ||
            !attr.HandleEqualityFilter)
            return;

        if (handler.Request.EqualityFilter.TryGetValue(Target.PropertyName!, out object? value) ||
            handler.Request.EqualityFilter.TryGetValue(Target.Name, out value))
        {
            if (value == null || value as string == "")
                return;

            if (!handler.AllowFilterField(Target) || !CanReadLinkingRow(handler.Context))
                throw new ArgumentOutOfRangeException(Target.PublicName,
                    $"Can't apply equality filter on field '{Target.PublicName}' for {handler.Row.GetType().Name}!");

            var values = new List<object>();

            if (value is not string && value is IEnumerable enumerable)
            {
                foreach (var val in enumerable)
                    if (itemKeyField.ConvertValue(val, CultureInfo.InvariantCulture) is { } item)
                        values.Add(item);
            }
            else if (itemKeyField.ConvertValue(value, CultureInfo.InvariantCulture) is { } item)
            {
                values.Add(item);
            }

            if (values.Count > 0)
            {
                // subquery aliases are registered in the root query, so a fixed name would
                // conflict when more than one linking set is filtered in the same query
                var ls = new Alias(itemKeyField.Fields.TableName, query.AutoAlias("ls"));

                var criteria = new Criteria(ls[thisKeyField]) == handler.Row.GetIdField() &
                    new Criteria(ls[itemKeyField]).In(values);

                if (filterField is not null)
                    criteria &= filterValue is null ? new Criteria(ls[filterField]).IsNull() :
                        new Criteria(ls[filterField]) == new ValueCriteria(filterValue);

                criteria &= ServiceQueryHelper.GetNotDeletedCriteria(rowFactory(), ls);

                query.Where(Criteria.Exists(
                    query.SubQuery()
                        .From(ls)
                        .Select("1")
                        .Where(criteria)
                        .ToString()));
            }

            if (Target.PropertyName != null)
                handler.IgnoreEqualityFilter(Target.PropertyName);
            handler.IgnoreEqualityFilter(Target.Name);
        }
    }

    /// <summary>
    /// The records of the linking row are read by its list handler for the values of the field, so the same permissions
    /// are required to filter by them.
    /// </summary>
    private bool CanReadLinkingRow(IRequestContext context)
    {
        var lookupAccessMode = false;
        if (!context.Permissions.HasPermission(rowType.GetCustomAttribute<ReadPermissionAttribute>(true)?.Permission ??
            SpecialPermissionKeys.Deny))
        {
            var lookupPermission = rowType.GetCustomAttribute<ServiceLookupPermissionAttribute>()?.Permission;
            if (string.IsNullOrEmpty(lookupPermission) || !context.Permissions.HasPermission(lookupPermission))
                return false;

            lookupAccessMode = true;
        }

        return CriteriaFieldExpressionReplacer.IsFieldFilterAllowed(itemKeyField, context.Permissions, lookupAccessMode) &&
            CriteriaFieldExpressionReplacer.IsFieldFilterAllowed(thisKeyField, context.Permissions, lookupAccessMode);
    }

    /// <inheritdoc/>
    public virtual Task OnPrepareQueryAsync(IListRequestHandler handler, SqlQuery query, CancellationToken cancellationToken = default)
    {
        OnPrepareQuery(handler, query);
        return Task.CompletedTask;
    }

    /// <inheritdoc/>
    public virtual void OnReturn(IRetrieveRequestHandler handler)
    {
        if (Target is null ||
            !handler.AllowSelectField(Target) ||
            !handler.ShouldSelectField(Target))
            return;

        var listHandler = handlerFactory.CreateHandler<IListRequestProcessor>(rowType);
        var listRequest = BuildRetrieveListRequest(listHandler.CreateRequest().SuppressPagingLimits(), handler);
        var response = listHandler.Process(handler.Connection, listRequest);
        FillRetrieveList(handler, response);
    }

    /// <inheritdoc/>
    public virtual Task OnReturnAsync(IRetrieveRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (Target is null ||
            !handler.AllowSelectField(Target) ||
            !handler.ShouldSelectField(Target))
            return Task.CompletedTask;

        return OnReturnAsyncCore(handler, cancellationToken);
    }

    private async Task OnReturnAsyncCore(IRetrieveRequestHandler handler, CancellationToken cancellationToken)
    {
        var listHandler = handlerFactory.CreateHandler<IListRequestProcessorAsync>(rowType);
        var listRequest = BuildRetrieveListRequest(listHandler.CreateRequest().SuppressPagingLimits(), handler);
        var response = await listHandler.ProcessAsync(handler.Connection, listRequest, cancellationToken).ConfigureAwait(false);
        FillRetrieveList(handler, response);
    }

    private ListRequest BuildRetrieveListRequest(ListRequest listRequest, IRetrieveRequestHandler handler)
    {
        var idField = handler.Row.GetIdField();
        listRequest.ColumnSelection = ColumnSelection.KeyOnly;
        listRequest.IncludeColumns = [itemKeyField.PublicName];
        listRequest.Criteria = thisKeyCriteria == new ValueCriteria(idField.AsObject(handler.Row)) & filterCriteria;
        return listRequest;
    }

    private void FillRetrieveList(IRetrieveRequestHandler handler, IListResponse response)
    {
        var list = listFactory();
        foreach (IRow item in response.Entities)
            list.Add(itemKeyField.AsObject(item));

        Target!.AsObject(handler.Row, list);
    }

    /// <inheritdoc/>
    public virtual void OnReturn(IListRequestHandler handler)
    {
        if (Target is null ||
            !handler.AllowSelectField(Target) ||
            !handler.ShouldSelectField(Target) ||
            handler.Response.Entities.IsEmptyOrNull())
            return;

        var idField = handler.Row.GetIdField();

        var listHandler = handlerFactory.CreateHandler<IListRequestProcessor>(rowType);
        var listRequest = listHandler.CreateRequest().SuppressPagingLimits();
        listRequest.ColumnSelection = ColumnSelection.KeyOnly;
        listRequest.IncludeColumns =
        [
            itemKeyField.PublicName,
            thisKeyField.PublicName
        ];

        var entities = handler.Response.Entities.Cast<IRow>().ToList();
        for (var start = 0; start < entities.Count; start += BatchSize)
        {
            var part = entities.GetRange(start, Math.Min(BatchSize, entities.Count - start));

            listRequest.Criteria = thisKeyCriteria.In(
                part.Select(idField.AsObject)) & filterCriteria;

            IListResponse response = listHandler.Process(
                handler.Connection, listRequest);

            FillListPart(handler, part, response);
        }
    }

    /// <inheritdoc/>
    public virtual Task OnReturnAsync(IListRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (Target is null ||
            !handler.AllowSelectField(Target) ||
            !handler.ShouldSelectField(Target) ||
            handler.Response.Entities.IsEmptyOrNull())
            return Task.CompletedTask;

        return OnReturnAsyncCore(handler, cancellationToken);
    }

    private async Task OnReturnAsyncCore(IListRequestHandler handler, CancellationToken cancellationToken)
    {
        var idField = handler.Row.GetIdField();

        var listHandler = handlerFactory.CreateHandler<IListRequestProcessorAsync>(rowType);
        var listRequest = listHandler.CreateRequest().SuppressPagingLimits();
        listRequest.ColumnSelection = ColumnSelection.KeyOnly;
        listRequest.IncludeColumns =
        [
            itemKeyField.PublicName,
            thisKeyField.PublicName
        ];

        var entities = handler.Response.Entities.Cast<IRow>().ToList();
        for (var start = 0; start < entities.Count; start += BatchSize)
        {
            var part = entities.GetRange(start, Math.Min(BatchSize, entities.Count - start));

            listRequest.Criteria = thisKeyCriteria.In(
                part.Select(idField.AsObject)) & filterCriteria;

            var response = await listHandler.ProcessAsync(
                handler.Connection, listRequest, cancellationToken).ConfigureAwait(false);

            FillListPart(handler, part, response);
        }
    }

    private void FillListPart(IListRequestHandler handler, IEnumerable<IRow> part, IListResponse response)
    {
        var idField = handler.Row.GetIdField();
        var lookup = response.Entities.Cast<IRow>()
            .ToLookup(x => thisKeyField.AsObject(x)!.ToString());

        foreach (var row in part)
        {
            var list = listFactory();
            var matching = lookup[idField.AsObject(row)!.ToString()];
            foreach (var x in matching)
                list.Add(itemKeyField.AsObject(x));

            Target!.AsObject(row, list);
        }
    }

    private void InsertDetail(IUnitOfWork uow, object masterId, object itemKey)
    {
        ArgumentNullException.ThrowIfNull(masterId);
        var detail = rowFactory();
        thisKeyField.AsObject(detail, masterId);
        itemKeyField.AsInvariant(detail, itemKey);
        filterField?.AsObject(detail, filterValue);

        var saveHandler = handlerFactory.CreateHandler<ISaveRequestProcessor>(rowType);
        var saveRequest = saveHandler.CreateRequest();
        saveRequest.Entity = detail;
        saveHandler.Process(uow, saveRequest, SaveRequestType.Create);
    }

    private Task<SaveResponse> InsertDetailAsync(IUnitOfWork uow, object masterId, object itemKey,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(masterId);

        var detail = rowFactory();
        thisKeyField.AsObject(detail, masterId);
        itemKeyField.AsInvariant(detail, itemKey);
        filterField?.AsObject(detail, filterValue);

        var saveHandler = handlerFactory.CreateHandler<ISaveRequestProcessorAsync>(rowType);
        var saveRequest = saveHandler.CreateRequest();
        saveRequest.Entity = detail;
        return saveHandler.ProcessAsync(uow, saveRequest, SaveRequestType.Create, cancellationToken);
    }

    private void DeleteDetail(IUnitOfWork uow, object detailId, bool ignoreDisplayOrder = false)
    {
        ArgumentNullException.ThrowIfNull(detailId);
        var deleteHandler = handlerFactory.CreateHandler<IDeleteRequestProcessor>(rowType);
        var deleteRequest = deleteHandler.CreateRequest();
        deleteRequest.EntityId = detailId;
        deleteRequest.IgnoreDisplayOrder = ignoreDisplayOrder;
        deleteHandler.Process(uow, deleteRequest);
    }

    private Task<DeleteResponse> DeleteDetailAsync(IUnitOfWork uow, object detailId, bool ignoreDisplayOrder = false,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(detailId);
        var deleteHandler = handlerFactory.CreateHandler<IDeleteRequestProcessorAsync>(rowType);
        var deleteRequest = deleteHandler.CreateRequest();
        deleteRequest.EntityId = detailId;
        deleteRequest.IgnoreDisplayOrder = ignoreDisplayOrder;
        return deleteHandler.ProcessAsync(uow, deleteRequest, cancellationToken);
    }

    private void DetailListSave(IUnitOfWork uow, object masterId, List<IRow> oldRows,
        IList<object> newItemKeys)
    {
        ArgumentNullException.ThrowIfNull(masterId);

        var newKeys = newItemKeys.Where(x => x != null).Distinct().ToList();

        if (oldRows.Count == 0)
        {
            foreach (object itemKey in newKeys)
                InsertDetail(uow, masterId, itemKey);

            return;
        }

        if (newKeys.Count == 0)
        {
            var rowIdField = rowFactory().GetIdField();
            foreach (IRow entity in oldRows)
                DeleteDetail(uow, rowIdField.AsObject(entity)!);

            return;
        }

        var changes = ComputeDetailChanges(oldRows, newKeys);

        foreach (var row in changes.RowsToDelete)
            DeleteDetail(uow, row.GetIdField().AsObject(row)!);

        foreach (object itemKey in changes.KeysToInsert)
            InsertDetail(uow, masterId, itemKey);
    }

    private async Task DetailListSaveAsync(IUnitOfWork uow, object masterId, List<IRow> oldRows,
        IList<object> newItemKeys, CancellationToken cancellationToken = default)
    {
        var newKeys = newItemKeys.Where(x => x != null).Distinct().ToList();

        if (oldRows.Count == 0)
        {
            foreach (object itemKey in newKeys)
                await InsertDetailAsync(uow, masterId, itemKey, cancellationToken).ConfigureAwait(false);

            return;
        }

        if (newKeys.Count == 0)
        {
            var rowIdField = rowFactory().GetIdField();
            foreach (IRow entity in oldRows)
                await DeleteDetailAsync(uow, rowIdField.AsObject(entity)!, cancellationToken: cancellationToken).ConfigureAwait(false);

            return;
        }

        var changes = ComputeDetailChanges(oldRows, newKeys);

        foreach (var row in changes.RowsToDelete)
            await DeleteDetailAsync(uow, row.GetIdField().AsObject(row)!, cancellationToken: cancellationToken).ConfigureAwait(false);

        foreach (object itemKey in changes.KeysToInsert)
            await InsertDetailAsync(uow, masterId, itemKey, cancellationToken).ConfigureAwait(false);
    }

    private DetailChanges ComputeDetailChanges(List<IRow> oldRows, IList<object> newItemKeys)
    {
        var oldByItemKey = BuildOldByItemKey(oldRows);
        var rowsToDelete = new List<IRow>();

        if (attr.PreserveOrder)
        {
            // the order is the one the records are inserted in, so they are all inserted again
            // unless removing the old ones and adding the new ones to the end gives the new order
            var newKeys = newItemKeys.Select(x => x.ToString()!).ToList();
            var remaining = oldRows.Select(x => itemKeyField.AsObject(x)?.ToString())
                .Where(x => x != null && newKeys.Contains(x)).ToList();

            if (!remaining.Concat(newKeys.Where(x => !oldByItemKey.ContainsKey(x))).SequenceEqual(newKeys))
            {
                rowsToDelete.AddRange(oldRows);
                oldByItemKey = [];
            }
        }

        var newByItemKey = new HashSet<string>();
        foreach (object item in newItemKeys)
        {
            if (item != null)
                newByItemKey.Add(item.ToString()!);
        }

        foreach (IRow item in oldRows)
        {
            if (rowsToDelete.Contains(item))
                continue;

            var itemKey = itemKeyField.AsObject(item);
            if (itemKey == null || !newByItemKey.Contains(itemKey.ToString()!))
                rowsToDelete.Add(item);
        }

        var keysToInsert = new List<object>();
        foreach (object itemKey in newItemKeys)
        {
            if (oldByItemKey.ContainsKey(itemKey.ToString()!))
                continue;

            keysToInsert.Add(itemKey);
        }

        return new DetailChanges(rowsToDelete, keysToInsert);
    }

    private sealed class DetailChanges(List<IRow> rowsToDelete, List<object> keysToInsert)
    {
        public List<IRow> RowsToDelete { get; } = rowsToDelete;
        public List<object> KeysToInsert { get; } = keysToInsert;
    }

    private Dictionary<string, IRow> BuildOldByItemKey(List<IRow> oldRows)
    {
        var oldByItemKey = new Dictionary<string, IRow>(oldRows.Count);
        foreach (IRow item in oldRows)
        {
            var itemKey = itemKeyField.AsObject(item);
            if (itemKey != null)
                oldByItemKey[itemKey.ToString()!] = item;
        }

        return oldByItemKey;
    }

    /// <inheritdoc/>
    public virtual void OnAfterSave(ISaveRequestHandler handler)
    {
        if (Target!.AsObject(handler.Row) is not IList newList)
            return;

        var idField = handler.Row.GetIdField();
        var masterId = idField.AsObject(handler.Row);

        if (handler.IsCreate)
        {
            foreach (object itemKey in newList.Cast<object>().Where(x => x != null).Distinct())
                InsertDetail(handler.UnitOfWork, masterId!, itemKey);

            return;
        }

        var oldRows = GetOldRows(masterId!, handler.Connection);

        DetailListSave(handler.UnitOfWork, masterId!, oldRows,
            [.. newList.Cast<object>()]);
    }

    /// <inheritdoc/>
    public override async Task OnAfterSaveAsync(ISaveRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (Target!.AsObject(handler.Row) is not IList newList)
            return;

        var idField = handler.Row.GetIdField();
        var masterId = idField.AsObject(handler.Row);

        if (handler.IsCreate)
        {
            foreach (object itemKey in newList.Cast<object>().Where(x => x != null).Distinct())
                await InsertDetailAsync(handler.UnitOfWork, masterId!, itemKey, cancellationToken).ConfigureAwait(false);

            return;
        }

        var oldRows = await GetOldRowsAsync(masterId!, handler.Connection, cancellationToken).ConfigureAwait(false);

        await DetailListSaveAsync(handler.UnitOfWork, masterId!, oldRows,
            [.. newList.Cast<object>()], cancellationToken).ConfigureAwait(false);
    }

    private List<IRow> GetOldRows(object masterId, IDbConnection connection)
    {
        ArgumentNullException.ThrowIfNull(masterId);
        var oldRows = new List<IRow>();

        var row = rowFactory();
        var rowIdField = row.GetIdField();

        BuildOldRowsQuery(connection, row, rowIdField, itemKeyField, masterId)
            .ForEach(connection, () =>
            {
                oldRows.Add(row.Clone());
            });

        return oldRows;
    }

    private async Task<List<IRow>> GetOldRowsAsync(object masterId, IDbConnection connection,
        CancellationToken cancellationToken = default)
    {
        var oldRows = new List<IRow>();

        var row = rowFactory();
        var rowIdField = row.GetIdField();

        await BuildOldRowsQuery(connection, row, rowIdField, itemKeyField, masterId)
            .ForEachAsync(connection, () =>
            {
                oldRows.Add(row.Clone());
            }, cancellationToken: cancellationToken).ConfigureAwait(false);

        return oldRows;
    }

    private SqlQuery BuildOldRowsQuery(IDbConnection connection, IRow row, Field rowIdField, Field itemKeyField, object masterId)
    {
        return new SqlQuery()
            .Dialect(connection.GetDialect())
            .From(row)
            .Select(rowIdField)
            .Select(itemKeyField)
            .OrderBy(rowIdField)
            .Where(
                thisKeyField == new ValueCriteria(masterId) &
                queryCriteria);
    }

    /// <inheritdoc/>
    public virtual void OnBeforeDelete(IDeleteRequestHandler handler)
    {
        if (Target is null ||
            (Target.Flags & FieldFlags.Updatable) != FieldFlags.Updatable)
            return;

        if (!attr.ForceCascadeDelete && ServiceQueryHelper.UseSoftDelete(handler.Row))
            return;

        var idField = handler.Row.GetIdField();
        var masterId = idField.AsObject(handler.Row);

        var deleteList = GetDeleteList(masterId!, handler.Connection);
        // the whole group is deleted, so there is no need to order the rest of it after each one
        var ignoreDisplayOrder = rowFactory() is IParentIdRow parentIdRow && ReferenceEquals(parentIdRow.ParentIdField, thisKeyField);
        foreach (var id in deleteList)
            DeleteDetail(handler.UnitOfWork, id, ignoreDisplayOrder);
    }

    /// <inheritdoc/>
    public override async Task OnBeforeDeleteAsync(IDeleteRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (Target is null ||
            (Target.Flags & FieldFlags.Updatable) != FieldFlags.Updatable)
            return;

        if (!attr.ForceCascadeDelete && ServiceQueryHelper.UseSoftDelete(handler.Row))
            return;

        var idField = handler.Row.GetIdField();
        var masterId = idField.AsObject(handler.Row);

        var deleteList = await GetDeleteListAsync(masterId!, handler.Connection, cancellationToken).ConfigureAwait(false);
        // the whole group is deleted, so there is no need to order the rest of it after each one
        var ignoreDisplayOrder = rowFactory() is IParentIdRow parentIdRow && ReferenceEquals(parentIdRow.ParentIdField, thisKeyField);
        foreach (var id in deleteList)
            await DeleteDetailAsync(handler.UnitOfWork, id, ignoreDisplayOrder, cancellationToken).ConfigureAwait(false);
    }

    private List<object> GetDeleteList(object masterId, IDbConnection connection)
    {
        ArgumentNullException.ThrowIfNull(masterId);

        var row = rowFactory();
        var rowIdField = row.GetIdField();

        var deleteList = new List<object>();
        BuildDeleteListQuery(connection, row, rowIdField, masterId)
            .ForEach(connection, () =>
            {
                deleteList.Add(rowIdField.AsObject(row)!);
            });

        return deleteList;
    }

    private async Task<List<object>> GetDeleteListAsync(object masterId, IDbConnection connection,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(masterId);

        var row = rowFactory();
        var rowIdField = row.GetIdField();

        var deleteList = new List<object>();
        await BuildDeleteListQuery(connection, row, rowIdField, masterId)
            .ForEachAsync(connection, () =>
            {
                deleteList.Add(rowIdField.AsObject(row)!);
            }, cancellationToken: cancellationToken).ConfigureAwait(false);

        return deleteList;
    }

    private SqlQuery BuildDeleteListQuery(IDbConnection connection, IRow row, Field rowIdField, object masterId)
    {
        ArgumentNullException.ThrowIfNull(masterId);

        return new SqlQuery()
            .Dialect(connection.GetDialect())
            .From(row)
            .Select(rowIdField)
            .Where(
                thisKeyField == new ValueCriteria(masterId) &
                queryCriteria);
    }
}
