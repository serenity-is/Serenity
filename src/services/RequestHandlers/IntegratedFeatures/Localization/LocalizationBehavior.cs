using System.Collections;

namespace Serenity.Services;

/// <summary>
/// Behavior for handling localizable rows / properties.
/// </summary>
/// <remarks>
/// Initializes a new instance of the class.
/// </remarks>
/// <param name="handlerFactory">Default handler factory</param>
/// <exception cref="ArgumentNullException"><paramref name="handlerFactory"/> is <c>null</c>.</exception>
public class LocalizationBehavior(IDefaultHandlerFactory handlerFactory) : BaseSaveDeleteBehaviorAsync,
    ISaveBehaviorSync, IDeleteBehaviorSync, IRetrieveBehaviorSync, IRetrieveBehaviorAsync, IImplicitBehavior
{
    private const int MaxLanguages = 500;

    private readonly IDefaultHandlerFactory handlerFactory = handlerFactory ?? throw new ArgumentNullException(nameof(handlerFactory));
    private int rowPrefixLength;
    private Func<IIdRow> rowFactory = null!;
    private Type localRowType = null!;
    private Func<ILocalizationRow> localRowFactory = null!;
    private int localRowPrefixLength;
    private Field foreignKeyField = null!;
    private Field localRowIdField = null!;
    private StringField cultureIdField = null!;
    private ILocalizationRow localRowInstance = null!;
    private BaseCriteria foreignKeyCriteria = null!;
    private Func<IDictionary> dictionaryFactory = null!;

    /// <inheritdoc/>
    public bool ActivateFor(IRow row)
    {
        if (row.GetType().GetCustomAttribute<LocalizationRowAttribute>() is not { } attr)
            return false;

        localRowType = attr.LocalizationRow;
        if (!typeof(ILocalizationRow).IsAssignableFrom(localRowType))
        {
            throw new ArgumentException(string.Format(
                "Row type '{0}' has a LocalizationRowAttribute, " +
                "but its localization row type ('{1}') doesn't implement ILocalizationRow interface!",
                    row.GetType().FullName, localRowType.FullName));
        }

        if (!typeof(IIdRow).IsAssignableFrom(localRowType))
        {
            throw new ArgumentException(string.Format(
                "Row type '{0}' has a LocalizationRowAttribute, " +
                "but its localization row type ('{1}') doesn't implement IIdRow interface!",
                    row.GetType().FullName, localRowType.FullName));
        }

        if (row is not IIdRow)
        {
            throw new ArgumentException(string.Format(
                "Row type '{0}' has a LocalizationRowAttribute, " +
                "but row type itself doesn't implement IIdRow interface!",
                    row.GetType().FullName));
        }

        var rowType = row.GetType();
        rowFactory = () => (IIdRow)Activator.CreateInstance(rowType)!;
        localRowFactory = () => (ILocalizationRow)Activator.CreateInstance(localRowType)!;

        var localRow = localRowFactory();
        localRowInstance = localRow;

        rowPrefixLength = PrefixHelper.DeterminePrefixLength(row.EnumerateTableFields(),
            x => x.Name);
        localRowPrefixLength = PrefixHelper.DeterminePrefixLength(localRow.EnumerateTableFields(),
            x => x.Name);
        localRowIdField = localRow.GetIdField();
        cultureIdField = localRow.CultureIdField;

        var foreignKeyFieldName = attr.MappedIdField ?? row.GetIdField().PropertyName;
        foreignKeyField = localRow.FindFieldByPropertyOrFieldName(foreignKeyFieldName) ??
            throw new ArgumentException(string.Format(
                "Row type '{0}' has a LocalizationRowAttribute, " +
                "but its localization row type ('{1}') doesn't have a field with name '{2}'!",
                    row.GetType().FullName, localRowType.FullName, foreignKeyFieldName));
        var dictionaryType = typeof(Dictionary<,>).MakeGenericType(typeof(string), row.GetType());
        dictionaryFactory = () => (IDictionary)Activator.CreateInstance(dictionaryType)!;

        foreignKeyCriteria = new Criteria(foreignKeyField.PublicName);
        return true;
    }

    private Field? GetLocalizationMatch(Field field)
    {
        return GetLocalizationMatch(field, localRowInstance, localRowPrefixLength, rowPrefixLength);
    }

    /// <summary>
    /// Gets localization match for a field
    /// </summary>
    /// <param name="field">Field</param>
    /// <param name="localRowInstance">Local row instance</param>
    /// <param name="localRowPrefixLength">Local row field name prefix length</param>
    /// <param name="rowPrefixLength">Row field name prefix length</param>
    public static Field? GetLocalizationMatch(Field field, ILocalizationRow localRowInstance,
        int localRowPrefixLength = 0, int rowPrefixLength = 0)
    {
        if (!field.IsTableField())
            return null;

        if (field.GetAttribute<LocalizableAttribute>()?.IsLocalizable == false)
            return null;

        if (ReferenceEquals(field, field.Fields.IdField))
            return null;

        var searchName = field.Name;
        if (rowPrefixLength > 0)
            searchName = searchName[rowPrefixLength..];

        if (localRowPrefixLength > 0)
            searchName = localRowInstance.GetIdField().Name[..localRowPrefixLength] + searchName;

        var match = localRowInstance.FindField(searchName);
        if (match is null && field.PropertyName != null)
            match = localRowInstance.FindFieldByPropertyName(field.PropertyName);

        if (match is null)
            return null;

        if (!match.IsTableField())
            return null;

        if (match.GetAttribute<LocalizableAttribute>()?.IsLocalizable == false)
            return null;

        if (ReferenceEquals(match, localRowInstance.IdField) ||
            ReferenceEquals(match, localRowInstance.CultureIdField))
            return null;

        if (localRowInstance is IIsActiveRow iar &&
            ReferenceEquals(match, iar.IsActiveField))
            return null;

        if (localRowInstance is IIsDeletedRow idr &&
            ReferenceEquals(match, idr.IsDeletedField))
            return null;

        if (localRowInstance is IInsertDateRow insertDateRow &&
            ReferenceEquals(match, insertDateRow.InsertDateField))
            return null;

        if (localRowInstance is IInsertUserIdRow insertUserIdRow &&
            ReferenceEquals(match, insertUserIdRow.InsertUserIdField))
            return null;

        if (localRowInstance is IUpdateDateRow updateDateRow &&
            ReferenceEquals(match, updateDateRow.UpdateDateField))
            return null;

        if (localRowInstance is IUpdateUserIdRow updateUserIdRow &&
            ReferenceEquals(match, updateUserIdRow.UpdateUserIdField))
            return null;

        return match;
    }

    private object? GetOldLocalizationRowId(IDbConnection connection, object? recordId, string? cultureId)
    {
        if (recordId is null || cultureId is null)
            return null;

        var row = localRowInstance.CreateNew();
        if (BuildOldLocalizationRowQuery(row, recordId, cultureId)
                .GetFirst(connection))
            return localRowIdField.AsObject(row);

        return null;
    }

    private async Task<object?> GetOldLocalizationRowIdAsync(IDbConnection connection, object? recordId, string? cultureId,
        CancellationToken cancellationToken = default)
    {
        if (recordId is null || cultureId is null)
            return null;

        var row = localRowInstance.CreateNew();
        if (await BuildOldLocalizationRowQuery(row, recordId, cultureId)
                .GetFirstAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            return localRowIdField.AsObject(row);

        return null;
    }

    private SqlQuery BuildOldLocalizationRowQuery(IRow row, object recordId, string cultureId, bool selectAll = false)
    {
        var query = new SqlQuery()
            .From(row)
            .WhereEqual(foreignKeyField, recordId)
            .WhereEqual(cultureIdField, cultureId);

        return selectAll ? query.SelectTableFields() : query.Select(localRowIdField);
    }

    private IRow? LoadOldLocalizationRow(IDbConnection connection, object? recordId, string? cultureId, object? oldId)
    {
        if (oldId is null || recordId is null || cultureId is null)
            return null;

        var row = localRowInstance.CreateNew();
        return BuildOldLocalizationRowQuery(row, recordId, cultureId, selectAll: true).GetFirst(connection)
            ? row : null;
    }

    private async Task<IRow?> LoadOldLocalizationRowAsync(IDbConnection connection, object? recordId, string? cultureId,
        object? oldId, CancellationToken cancellationToken = default)
    {
        if (oldId is null || recordId is null || cultureId is null)
            return null;

        var row = localRowInstance.CreateNew();
        return await BuildOldLocalizationRowQuery(row, recordId, cultureId, selectAll: true)
            .GetFirstAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false)
            ? row : null;
    }

    /// <summary>
    /// Determines whether the master field may be edited by the current user for the current
    /// operation, mirroring the save handler's editable field logic. Localization values are
    /// only copied for fields that pass this check; otherwise a <see cref="ValidationError"/>
    /// is thrown, so field level permissions cannot be bypassed by sending values under
    /// <c>SaveRequest.Localizations</c>.
    /// </summary>
    /// <param name="handler">Save request handler.</param>
    /// <param name="field">Master row field.</param>
    /// <returns>True if the field is editable.</returns>
    private static bool IsFieldEditable(ISaveRequestHandler handler, Field field)
    {
        var flag = handler.IsCreate ? FieldFlags.Insertable : FieldFlags.Updatable;
        if ((field.Flags & flag) != flag)
            return false;

        var permission = handler.IsCreate ? field.InsertPermission : field.UpdatePermission;
        return permission is null || handler.Context.Permissions.HasPermission(permission);
    }

    private bool HasOtherTexts(IRow row, IRow localRow, IRow? oldLocalRow)
    {
        return oldLocalRow is not null && row.GetFields().Any(field =>
            !ReferenceEquals(field, row.IdField) &&
            GetLocalizationMatch(field) is { } match &&
            !localRow.IsAssigned(match) &&
            IsNonEmptyValue(match.AsObject(oldLocalRow)));
    }

    private static bool IsNonEmptyValue(object? value)
    {
        return value != null && (value is not string str || !string.IsNullOrWhiteSpace(str));
    }

    /// <inheritdoc/>
    public virtual void OnReturn(IRetrieveRequestHandler handler)
    {
        if (handler.Request == null ||
            handler.Request.IncludeColumns == null ||
            !handler.Request.IncludeColumns.Contains("Localizations"))
            return;

        var localIdField = handler.Row.GetIdField();

        var listHandler = handlerFactory.CreateHandler<IListRequestProcessor>(localRowType);
        var listRequest = listHandler.CreateRequest().SuppressPagingLimits();
        PopulateListRequest(listRequest, localIdField, handler);

        var response = listHandler.Process(handler.Connection, listRequest);
        FillLocalizations(handler, response);
    }

    /// <inheritdoc/>
    public virtual Task OnReturnAsync(IRetrieveRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (handler.Request == null ||
            handler.Request.IncludeColumns == null ||
            !handler.Request.IncludeColumns.Contains("Localizations"))
            return Task.CompletedTask;

        return OnReturnAsyncCore(handler, cancellationToken);
    }

    private async Task OnReturnAsyncCore(IRetrieveRequestHandler handler, CancellationToken cancellationToken)
    {
        var localIdField = handler.Row.GetIdField();

        var listHandler = handlerFactory.CreateHandler<IListRequestProcessorAsync>(localRowType);
        var listRequest = listHandler.CreateRequest().SuppressPagingLimits();
        PopulateListRequest(listRequest, localIdField, handler);

        var response = await listHandler.ProcessAsync(handler.Connection, listRequest, cancellationToken).ConfigureAwait(false);
        FillLocalizations(handler, response);
    }

    private void PopulateListRequest(ListRequest listRequest, Field localIdField, IRetrieveRequestHandler handler)
    {
        listRequest.ColumnSelection = ColumnSelection.List;
        listRequest.Criteria = foreignKeyCriteria == new ValueCriteria(localIdField.AsObject(handler.Row));
    }

    private void FillLocalizations(IRetrieveRequestHandler handler, IListResponse response)
    {
        var row = rowFactory();
        var rowIdField = row.GetIdField();
        var fields = row.GetFields();
        var matches = new Field?[fields.Count];
        for (var i = 0; i < fields.Count; i++)
        {
            var field = fields[i];
            if (ReferenceEquals(field, rowIdField) ||
                !handler.AllowSelectField(field))
                continue;

            matches[i] = GetLocalizationMatch(field);
        }

        var dictionary = dictionaryFactory();
        foreach (IRow localRow in response.Entities)
        {
            row = rowFactory();
            row.TrackAssignments = true;
            rowIdField.AsObject(row, foreignKeyField.AsObject(localRow));

            for (var i = 0; i < fields.Count; i++)
            {
                var match = matches[i];
                if (match is not null)
                {
                    var field = fields[i];
                    var value = match.AsObject(localRow);
                    field.AsObject(row, value);
                }
            }

            var culture = cultureIdField[localRow];
            dictionary[culture == null ? "" : culture.ToString()] = row;
        }

        handler.Response.Localizations = dictionary;
    }

    private void SaveLocalRow(IUnitOfWork uow, ILocalizationRow localRow, object masterId, object? localRowId,
        bool ignoreConcurrencyVersion)
    {
        localRow = localRow.Clone();

        foreignKeyField.AsObject(localRow, masterId);
        localRow.GetIdField().AsObject(localRow, localRowId);

        var saveHandler = handlerFactory.CreateHandler<ISaveRequestProcessor>(localRowType);
        var saveRequest = saveHandler.CreateRequest();
        saveRequest.Entity = localRow;
        saveRequest.IgnoreConcurrencyVersion = ignoreConcurrencyVersion;
        saveHandler.Process(uow, saveRequest, localRowId == null ? SaveRequestType.Create : SaveRequestType.Update);
    }

    private async Task SaveLocalRowAsync(IUnitOfWork uow, ILocalizationRow localRow, object masterId, object? localRowId,
        bool ignoreConcurrencyVersion, CancellationToken cancellationToken = default)
    {
        localRow = localRow.Clone();

        foreignKeyField.AsObject(localRow, masterId);
        localRow.GetIdField().AsObject(localRow, localRowId);

        var saveHandler = handlerFactory.CreateHandler<ISaveRequestProcessorAsync>(localRowType);
        var saveRequest = saveHandler.CreateRequest();
        saveRequest.Entity = localRow;
        saveRequest.IgnoreConcurrencyVersion = ignoreConcurrencyVersion;
        await saveHandler.ProcessAsync(uow, saveRequest,
            localRowId == null ? SaveRequestType.Create : SaveRequestType.Update, cancellationToken).ConfigureAwait(false);
    }

    private void DeleteLocalRow(IUnitOfWork uow, object detailId)
    {
        var deleteHandler = handlerFactory.CreateHandler<IDeleteRequestProcessor>(localRowType);
        var deleteRequest = deleteHandler.CreateRequest();
        deleteRequest.EntityId = detailId;
        deleteHandler.Process(uow, deleteRequest);
    }

    private Task<DeleteResponse> DeleteLocalRowAsync(IUnitOfWork uow, object detailId, CancellationToken cancellationToken = default)
    {
        var deleteHandler = handlerFactory.CreateHandler<IDeleteRequestProcessorAsync>(localRowType);
        var deleteRequest = deleteHandler.CreateRequest();
        deleteRequest.EntityId = detailId;
        return deleteHandler.ProcessAsync(uow, deleteRequest, cancellationToken);
    }

    /// <summary>
    /// Refuses a save request with more languages than any record needs, as each is searched or compared on its own.
    /// </summary>
    internal static void ValidateLanguageCount(IDictionary localizations)
    {
        if (localizations.Count > MaxLanguages)
            throw new ValidationError("InvalidLocalization", null, string.Format(CultureInfo.InvariantCulture,
                "A record can't have localizations for more than {0} languages!", MaxLanguages));
    }

    /// <inheritdoc/>
    public virtual void OnAfterSave(ISaveRequestHandler handler)
    {
        var localizations = handler.Request.Localizations;
        if (localizations == null)
            return;

        ValidateLanguageCount(localizations);

        var idField = handler.Row.GetIdField();
        var masterId = idField.AsObject(handler.Row);

        foreach (DictionaryEntry pair in localizations)
        {
            var cultureId = cultureIdField.ConvertValue(pair.Key, CultureInfo.InvariantCulture)?.ToString();
            if (string.IsNullOrEmpty(cultureId))
                throw DataValidation.RequiredError(cultureIdField, handler.Context.Localizer);

            if (pair.Value is not IRow row)
                throw new ValidationError("InvalidLocalization", null, string.Format(
                    "Localization value for culture '{0}' is not valid!", cultureId));

            var oldId = handler.IsCreate ? null : GetOldLocalizationRowId(handler.UnitOfWork.Connection, masterId, cultureId);
            var localRow = localRowFactory();
            localRow.TrackAssignments = true;
            if (oldId == null)
                cultureIdField[localRow] = cultureId;

            bool anyNonEmpty = false;
            IRow? oldLocalRow = null;

            foreach (var field in row.GetFields())
            {
                if (ReferenceEquals(field, idField))
                    continue;

                if (!row.IsAssigned(field))
                    continue;

                var match = GetLocalizationMatch(field) ?? throw new ValidationError("CantLocalize", field.Name, string.Format("{0} field is not localizable!",
                        field.PublicName));
                var value = field.AsObject(row);

                if (!IsFieldEditable(handler, field))
                {
                    oldLocalRow ??= LoadOldLocalizationRow(handler.UnitOfWork.Connection, masterId, cultureId, oldId);
                    if (oldLocalRow is not null && handler.CanRead(field) && !handler.IsNeverSelected(field) &&
                        Equals(match.AsObject(oldLocalRow), value))
                    {
                        anyNonEmpty |= IsNonEmptyValue(value);
                        continue;
                    }

                    throw DataValidation.ReadOnlyError(field, handler.Context.Localizer);
                }

                match.AsObject(localRow, value);

                if (IsNonEmptyValue(value))
                    anyNonEmpty = true;
            }

            // the texts of other fields, e.g. the ones that are not in the form, should not be deleted
            if (!anyNonEmpty && oldId != null)
            {
                oldLocalRow ??= LoadOldLocalizationRow(handler.UnitOfWork.Connection, masterId, cultureId, oldId);
                anyNonEmpty = HasOtherTexts(row, localRow, oldLocalRow);
            }

            if (anyNonEmpty)
                SaveLocalRow(handler.UnitOfWork, localRow, masterId!, oldId,
                    handler.Request.IgnoreConcurrencyVersion);
            else if (oldId != null)
                DeleteLocalRow(handler.UnitOfWork, oldId);
        }
    }

    /// <inheritdoc/>
    public override async Task OnAfterSaveAsync(ISaveRequestHandler handler, CancellationToken cancellationToken = default)
    {
        var localizations = handler.Request.Localizations;
        if (localizations == null)
            return;

        ValidateLanguageCount(localizations);

        var idField = handler.Row.GetIdField();
        var masterId = idField.AsObject(handler.Row);

        foreach (DictionaryEntry pair in localizations)
        {
            var cultureId = cultureIdField.ConvertValue(pair.Key, CultureInfo.InvariantCulture)?.ToString();
            if (string.IsNullOrEmpty(cultureId))
                throw DataValidation.RequiredError(cultureIdField, handler.Context.Localizer);

            if (pair.Value is not IRow row)
                throw new ValidationError("InvalidLocalization", null, string.Format(
                    "Localization value for culture '{0}' is not valid!", cultureId));

            var oldId = handler.IsCreate ? null : await GetOldLocalizationRowIdAsync(handler.UnitOfWork.Connection, masterId, cultureId, cancellationToken).ConfigureAwait(false);
            var localRow = localRowFactory();
            localRow.TrackAssignments = true;
            if (oldId == null)
                cultureIdField[localRow] = cultureId;

            bool anyNonEmpty = false;
            IRow? oldLocalRow = null;

            foreach (var field in row.GetFields())
            {
                if (ReferenceEquals(field, idField))
                    continue;

                if (!row.IsAssigned(field))
                    continue;

                var match = GetLocalizationMatch(field) ?? throw new ValidationError("CantLocalize", field.Name, string.Format("{0} field is not localizable!",
                        field.PublicName));
                var value = field.AsObject(row);

                if (!IsFieldEditable(handler, field))
                {
                    oldLocalRow ??= await LoadOldLocalizationRowAsync(handler.UnitOfWork.Connection, masterId, cultureId,
                        oldId, cancellationToken).ConfigureAwait(false);
                    if (oldLocalRow is not null && handler.CanRead(field) && !handler.IsNeverSelected(field) &&
                        Equals(match.AsObject(oldLocalRow), value))
                    {
                        anyNonEmpty |= IsNonEmptyValue(value);
                        continue;
                    }

                    throw DataValidation.ReadOnlyError(field, handler.Context.Localizer);
                }

                match.AsObject(localRow, value);

                if (IsNonEmptyValue(value))
                    anyNonEmpty = true;
            }

            // the texts of other fields, e.g. the ones that are not in the form, should not be deleted
            if (!anyNonEmpty && oldId != null)
            {
                oldLocalRow ??= await LoadOldLocalizationRowAsync(handler.UnitOfWork.Connection, masterId, cultureId,
                    oldId, cancellationToken).ConfigureAwait(false);
                anyNonEmpty = HasOtherTexts(row, localRow, oldLocalRow);
            }

            if (anyNonEmpty)
                await SaveLocalRowAsync(handler.UnitOfWork, localRow, masterId!, oldId,
                    handler.Request.IgnoreConcurrencyVersion, cancellationToken).ConfigureAwait(false);
            else if (oldId != null)
                await DeleteLocalRowAsync(handler.UnitOfWork, oldId, cancellationToken).ConfigureAwait(false);
        }
    }

    /// <inheritdoc/>
    public virtual void OnBeforeDelete(IDeleteRequestHandler handler)
    {
        if (ServiceQueryHelper.UseSoftDelete(handler.Row))
            return;

        var deleteList = GetLocalRowIdList(handler);

        foreach (var localId in deleteList)
            DeleteLocalRow(handler.UnitOfWork, localId);
    }

    /// <inheritdoc/>
    public override async Task OnBeforeDeleteAsync(IDeleteRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (ServiceQueryHelper.UseSoftDelete(handler.Row))
            return;

        var deleteList = await GetLocalRowIdListAsync(handler, cancellationToken).ConfigureAwait(false);

        foreach (var localId in deleteList)
            await DeleteLocalRowAsync(handler.UnitOfWork, localId, cancellationToken).ConfigureAwait(false);
    }

    private List<object> GetLocalRowIdList(IDeleteRequestHandler handler)
    {
        var idField = handler.Row.GetIdField();
        var localRow = localRowFactory();

        var deleteList = new List<object>();
        new SqlQuery()
                .Dialect(handler.Connection.GetDialect())
                .From(localRow)
                .Select(localRowIdField)
                .Where(
                    foreignKeyField == new ValueCriteria(idField.AsSqlValue(handler.Row)))
                .ForEach(handler.Connection, () =>
                {
                    deleteList.Add(localRowIdField.AsObject(localRow)!);
                });

        return deleteList;
    }

    private async Task<List<object>> GetLocalRowIdListAsync(IDeleteRequestHandler handler,
        CancellationToken cancellationToken = default)
    {
        var idField = handler.Row.GetIdField();
        var localRow = localRowFactory();

        var deleteList = new List<object>();
        await new SqlQuery()
                .Dialect(handler.Connection.GetDialect())
                .From(localRow)
                .Select(localRowIdField)
                .Where(
                    foreignKeyField == new ValueCriteria(idField.AsSqlValue(handler.Row)))
                .ForEachAsync(handler.Connection, () =>
                {
                    deleteList.Add(localRowIdField.AsObject(localRow)!);
                }, cancellationToken: cancellationToken).ConfigureAwait(false);

        return deleteList;
    }
}
