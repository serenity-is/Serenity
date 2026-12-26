namespace Serenity.Services;

/// <summary>
/// Generic base class for asynchronous save request handlers
/// </summary>
/// <typeparam name="TRow">Entity type</typeparam>
/// <typeparam name="TSaveRequest">Save request type</typeparam>
/// <typeparam name="TSaveResponse">Save response type</typeparam>
public class SaveRequestHandlerAsync<TRow, TSaveRequest, TSaveResponse> :
    SaveRequestHandlerBase<TRow, TSaveRequest, TSaveResponse>, ISaveRequestProcessorAsync,
    ISaveHandlerAsync<TRow, TSaveRequest, TSaveResponse>
    where TRow : class, IRow, IIdRow, new()
    where TSaveResponse : SaveResponse, new()
    where TSaveRequest : SaveRequest<TRow>, new()
{
    /// <summary>
    /// Lazy list of behaviors that is activated for this request.
    /// </summary>
    protected Lazy<ISaveBehaviorAsync[]> behaviors;

    private bool displayOrderFix;

    /// <summary>
    /// Initializes a new instance of the class.
    /// </summary>
    /// <param name="context">Request context</param>
    /// <exception cref="ArgumentNullException"><paramref name="context"/> is <c>null</c>.</exception>
    public SaveRequestHandlerAsync(IRequestContext context) : base(context)
    {
        behaviors = new Lazy<ISaveBehaviorAsync[]>(() =>
            [.. BehaviorProviderExtensions.AutoWrapBehaviors<ISaveBehavior, ISaveBehaviorSync, ISaveBehaviorAsync>(
                GetBehaviors(), behavior => new SyncToAsyncSaveBehaviorWrapper(behavior))]);
    }

    /// <summary>
    /// Processes the save request asynchronously. This is the entry point for the handler.
    /// </summary>
    /// <param name="unitOfWork">Unit of work</param>
    /// <param name="request">Request</param>
    /// <param name="requestType">Type of request, Create, Update or Auto</param>
    /// <param name="cancellationToken">Cancellation token</param>
    /// <exception cref="ArgumentNullException"><paramref name="unitOfWork"/> or <paramref name="request"/> is <c>null</c>.</exception>
    public async Task<TSaveResponse> ProcessAsync(IUnitOfWork unitOfWork, TSaveRequest request,
        SaveRequestType requestType = SaveRequestType.Auto, CancellationToken cancellationToken = default)
    {
        StateBag.Clear();

        UnitOfWork = unitOfWork ?? throw new ArgumentNullException(nameof(unitOfWork));
        Request = request ?? throw new ArgumentNullException(nameof(request));

        Response = new TSaveResponse();

        var succeeded = false;
        try
        {
            var response = await ProcessCoreAsync(request, requestType, cancellationToken).ConfigureAwait(false);
            succeeded = true;
            return response;
        }
        finally
        {
            behaviors.OnRequestEnd(this, succeeded);
        }
    }

    private async Task<TSaveResponse> ProcessCoreAsync(TSaveRequest request, SaveRequestType requestType,
        CancellationToken cancellationToken)
    {
        Row = ArgumentChecks.NotNull(request.Entity).Clone();

        if (requestType == SaveRequestType.Auto)
        {
            var idField = Row.GetIdField();
            if (Request.EntityId != null ||
                (idField.Flags.HasFlag(FieldFlags.AutoIncrement) && !idField.IsNullNoCheck(Row)))
                requestType = SaveRequestType.Update;
            else
                requestType = SaveRequestType.Create;
        }

        if (requestType == SaveRequestType.Update)
        {
            ValidateAndClearIdField();
            Old = new TRow();
            await LoadOldEntityAsync(cancellationToken).ConfigureAwait(false);
        }
        else
            Old = null;

        await ValidateRequestAsync(cancellationToken).ConfigureAwait(false);
        await SetInternalFieldsAsync(cancellationToken).ConfigureAwait(false);
        await BeforeSaveAsync(cancellationToken).ConfigureAwait(false);

        ClearNonTableAssignments();
        await ExecuteSaveAsync(cancellationToken).ConfigureAwait(false);

        await AfterSaveAsync(cancellationToken).ConfigureAwait(false);

        await PerformAuditingAsync(cancellationToken).ConfigureAwait(false);

        await OnReturnAsync(cancellationToken).ConfigureAwait(false);
        return Response;
    }

    /// <summary>
    /// Called before executing the insert/update statement
    /// </summary>
    protected virtual async Task BeforeSaveAsync(CancellationToken cancellationToken = default)
    {
        foreach (var behavior in behaviors.Value)
            await behavior.OnBeforeSaveAsync(this, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Called after executing the insert/update statement
    /// </summary>
    protected virtual async Task AfterSaveAsync(CancellationToken cancellationToken = default)
    {
        await HandleDisplayOrderAsync(afterSave: true, cancellationToken).ConfigureAwait(false);

        foreach (var behavior in behaviors.Value)
            await behavior.OnAfterSaveAsync(this, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Performs auditing
    /// </summary>
    protected virtual async Task PerformAuditingAsync(CancellationToken cancellationToken = default)
    {
        foreach (var behavior in behaviors.Value)
            await behavior.OnAuditAsync(this, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Invokes the passed save action method
    /// </summary>
    /// <param name="action">Save action method</param>
    /// <param name="cancellationToken">Cancellation token</param>
    protected virtual async Task InvokeSaveActionAsync(Func<Task> action, CancellationToken cancellationToken = default)
    {
        try
        {
            await action().ConfigureAwait(false);
        }
        catch (Exception exception)
        {
            foreach (var exceptionBehavior in behaviors.Value.OfExceptionType<ISaveExceptionBehavior>())
                exceptionBehavior.OnException(this, exception);

            throw;
        }
    }

    /// <summary>
    /// Executes the actual SQL save operation
    /// </summary>
    protected virtual async Task ExecuteSaveAsync(CancellationToken cancellationToken = default)
    {
        if (IsUpdate)
        {
            var idField = Row.GetIdField();

            if (Row.IsAnyFieldAssigned)
            {
                var concurrencyVersionField = (Row as IConcurrencyVersionRow)?.ConcurrencyVersionField;

                if (concurrencyVersionField is not null && concurrencyVersion is not null)
                {
                    var update = new SqlUpdate(Row.Table);
                    update.Set(Row);
                    update.Where(idField == new ValueCriteria(idField.AsSqlValue(Old!)) &
                        concurrencyVersionField == new ValueCriteria(concurrencyVersion));
                    await InvokeSaveActionAsync(async () =>
                    {
                        if (await update.ExecuteAsync(Connection!, ExpectedRows.ZeroOrOne,
                                cancellationToken: cancellationToken).ConfigureAwait(false) != 1)
                            throw DataValidation.ConcurrencyConflictError(Localizer);
                    }, cancellationToken).ConfigureAwait(false);
                }
                else if (idField.IndexCompare(Old!, Row, StringComparer.Ordinal) != 0)
                {
                    var update = new SqlUpdate(Row.Table);
                    update.Set(Row);
                    update.Where(idField == new ValueCriteria(idField.AsSqlValue(Old!)));
                    await InvokeSaveActionAsync(() => update.ExecuteAsync(Connection!, ExpectedRows.One,
                        cancellationToken: cancellationToken), cancellationToken).ConfigureAwait(false);
                }
                // there is nothing to set when only the ID, which is not changed, is assigned, e.g. in a table of IDs
                else if (Row.Fields.Any(x => !ReferenceEquals(x, idField) && Row.IsAssigned(x)))
                {
                    await InvokeSaveActionAsync(() => Connection.UpdateByIdAsync(Row, cancellationToken: cancellationToken),
                        cancellationToken).ConfigureAwait(false);
                }

                InvalidateCacheOnCommit();
            }
            else
                ValidateConcurrencyVersion();

            Response.EntityId = idField.AsObject(Row) ?? idField.AsObject(Old!);
        }
        else if (IsCreate)
        {
            var idField = Row.IdField;
            if (idField is not null &&
                idField.Flags.HasFlag(FieldFlags.AutoIncrement))
            {
                await InvokeSaveActionAsync(async () =>
                {
                    var entityId = await Connection.InsertAndGetIDAsync(Row, cancellationToken).ConfigureAwait(false);
                    Response.EntityId = entityId;
                    Row.GetIdField().AsInvariant(Row, entityId);
                }, cancellationToken).ConfigureAwait(false);
            }
            else
            {
                await InvokeSaveActionAsync(() => Connection.InsertAsync(Row, cancellationToken), cancellationToken).ConfigureAwait(false);

                if (idField is not null)
                    Response.EntityId = idField.AsObject(Row);
            }

            InvalidateCacheOnCommit();
        }
    }

    /// <summary>
    /// Handles display order field calculation before and after save
    /// </summary>
    /// <param name="afterSave">True if called after save</param>
    /// <param name="cancellationToken">Cancellation token</param>
    protected virtual async Task HandleDisplayOrderAsync(bool afterSave, CancellationToken cancellationToken = default)
    {
        if (Row is not IDisplayOrderRow displayOrderRow)
            return;

        if (IsCreate && !afterSave)
        {
            var value = displayOrderRow.DisplayOrderField.AsObject(Row);
            if (value == null || Convert.ToInt32(value) <= 0)
            {
                displayOrderFix = false;
                var filter = GetDisplayOrderFilter();
                displayOrderRow.DisplayOrderField.AsObject(Row,
                    await DisplayOrderHelper.GetNextValueAsync(Connection!, displayOrderRow, filter, cancellationToken).ConfigureAwait(false));
            }
            else
                displayOrderFix = true;
        }
        else if (!afterSave)
        {
            if (NeedsNextDisplayOrder(displayOrderRow))
                displayOrderRow.DisplayOrderField.AsObject(Row,
                    await DisplayOrderHelper.GetNextValueAsync(Connection!, displayOrderRow, GetDisplayOrderFilter(), cancellationToken).ConfigureAwait(false));
        }
        else if (afterSave &&
            ((IsCreate && displayOrderFix) ||
             (IsUpdate && displayOrderRow.DisplayOrderField[Old!] != displayOrderRow.DisplayOrderField[Row])))
        {
            await DisplayOrderHelper.ReorderValuesAsync(
                connection: Connection!,
                row: displayOrderRow,
                filter: GetDisplayOrderFilter(),
                recordID: Row.GetIdField().AsObject(Row),
                newDisplayOrder: displayOrderRow.DisplayOrderField[Row] ?? int.MaxValue,
                hasUniqueConstraint: displayOrderRow.DisplayOrderField.Flags.HasFlag(FieldFlags.Unique),
                cancellationToken: cancellationToken).ConfigureAwait(false);
        }

        // close the gap in the group that the record is moved from
        if (afterSave && IsUpdate && IsDisplayOrderGroupChanged(out var oldFilter))
        {
            await DisplayOrderHelper.ReorderValuesAsync(Connection!, displayOrderRow, oldFilter,
                hasUniqueConstraint: displayOrderRow.DisplayOrderField.Flags.HasFlag(FieldFlags.Unique),
                cancellationToken: cancellationToken).ConfigureAwait(false);
        }
    }

    /// <summary>
    /// Loads the old entity for an update operation
    /// </summary>
    protected virtual async Task LoadOldEntityAsync(CancellationToken cancellationToken = default)
    {
        if (!await (await PrepareQueryAsync(cancellationToken).ConfigureAwait(false)).GetFirstAsync(Connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            throw DataValidation.EntityNotFoundError(Row, GetRequestEntityId(), Localizer);
    }

    /// <summary>
    /// Called just before the response is returned
    /// </summary>
    protected virtual async Task OnReturnAsync(CancellationToken cancellationToken = default)
    {
        foreach (var behavior in behaviors.Value)
            await behavior.OnReturnAsync(this, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Prepares the query for selecting old record in an update operation.
    /// </summary>
    /// <returns>The prepared query.</returns>
    protected virtual async Task<SqlQuery> PrepareQueryAsync(CancellationToken cancellationToken = default)
    {
        var idField = Row.GetIdField();
        var id = Request.EntityId != null ?
            idField.ToSqlValue(EntityIdHelper.Convert(idField, Request.EntityId, Localizer))
            : idField.AsSqlValue(Row);

        var query = new SqlQuery()
            .Dialect(Connection.GetDialect())
            .From(Old!)
            .SelectTableFields()
            .WhereEqual(idField, id);

        foreach (var behavior in behaviors.Value)
            await behavior.OnPrepareQueryAsync(this, query, cancellationToken).ConfigureAwait(false);

        return query;
    }

    /// <summary>
    /// Sets values for internal fields
    /// </summary>
    protected virtual async Task SetInternalFieldsAsync(CancellationToken cancellationToken = default)
    {
        await HandleDisplayOrderAsync(afterSave: false, cancellationToken).ConfigureAwait(false);

        if (IsCreate)
        {
            SetTrimToEmptyFields();
            SetDefaultValues();
        }

        foreach (var behaviour in behaviors.Value)
            await behaviour.OnSetInternalFieldsAsync(this, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Validates the request by checking insert / update permissions.
    /// </summary>
    protected virtual async Task ValidateRequestAsync(CancellationToken cancellationToken = default)
    {
        ValidatePermissions();

        var editableFields = ValidateEditable();
        ValidateRequired(editableFields);

        if (IsUpdate)
            ValidateIsActive();

        await ValidateFieldValuesAsync(cancellationToken).ConfigureAwait(false);
        ValidateRequiredWhen();

        if (GetValidationForm() is { } formType)
            await ValidateFormAsync(formType, cancellationToken).ConfigureAwait(false);

        foreach (var behavior in behaviors.Value)
            await behavior.OnValidateRequestAsync(this, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Validates the row by a form, i.e. by what the form checks in the browser that the row doesn't, see
    /// <see cref="FormValidationAttribute"/>, awaiting the rules that can be checked asynchronously. It is called for the form of
    /// <see cref="SaveRequestHandlerBase{TRow, TSaveRequest, TSaveResponse}.GetValidationForm"/>, and can be called for others.
    /// </summary>
    /// <param name="formType">The type of the form.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <exception cref="ValidationError">A field is not valid by the form.</exception>
    protected virtual async Task ValidateFormAsync(Type formType, CancellationToken cancellationToken = default)
    {
        if (formType is null)
            throw new ArgumentNullException(nameof(formType));

        var failure = await ValidationRules.ValidateObjectAsync(Row, CreateFormValidationOptions(formType), cancellationToken)
            .ConfigureAwait(false);
        if (failure is not null)
            throw FormValidationError(failure);
    }

    /// <summary>
    /// Validates the values of the assigned fields by the validation rules of their properties, like
    /// <see cref="SaveRequestHandler{TRow, TSaveRequest, TSaveResponse}.ValidateFieldValues"/>, awaiting the rules that
    /// can be checked asynchronously, see <see cref="IAsyncValidationRule"/>.
    /// </summary>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <exception cref="ValidationError">One of the fields has an invalid value</exception>
    protected virtual async Task ValidateFieldValuesAsync(CancellationToken cancellationToken = default)
    {
        foreach (var (field, rules, context) in GetFieldValidations())
        {
            var value = field.AsObject(Row);
            foreach (var rule in rules)
            {
                var error = await ValidateFieldValueAsync(field, rule, value, context, cancellationToken).ConfigureAwait(false);
                if (error != null)
                    throw FieldValidationError(field, error);
            }
        }
    }

    /// <summary>
    /// Checks the value of a field by a validation rule asynchronously, see <see cref="ValidationRules.ValidateAsync"/>.
    /// </summary>
    /// <param name="field">The field.</param>
    /// <param name="rule">The rule.</param>
    /// <param name="value">The value of the field.</param>
    /// <param name="context">The context, of the row, for the field.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>The validation error message, or <c>null</c> if the value is valid.</returns>
    protected virtual ValueTask<string?> ValidateFieldValueAsync(Field field, System.ComponentModel.DataAnnotations.ValidationAttribute rule,
        object? value, System.ComponentModel.DataAnnotations.ValidationContext context, CancellationToken cancellationToken)
    {
        return ValidationRules.ValidateAsync(rule, value, context, cancellationToken);
    }

    async Task<SaveResponse> ISaveRequestProcessorAsync.ProcessAsync(IUnitOfWork uow, ISaveRequest request,
        SaveRequestType type, CancellationToken cancellationToken)
    {
        return await ProcessAsync(uow, (TSaveRequest)request, type, cancellationToken).ConfigureAwait(false);
    }

    /// <inheritdoc/>
    public Task<TSaveResponse> CreateAsync(IUnitOfWork uow, TSaveRequest request, CancellationToken cancellationToken = default)
    {
        return ProcessAsync(uow, request, SaveRequestType.Create, cancellationToken);
    }

    /// <inheritdoc/>
    public Task<TSaveResponse> UpdateAsync(IUnitOfWork uow, TSaveRequest request, CancellationToken cancellationToken = default)
    {
        return ProcessAsync(uow, request, SaveRequestType.Update, cancellationToken);
    }
}
