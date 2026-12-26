namespace Serenity.Services;

/// <summary>
/// Generic base class for save request handlers
/// </summary>
/// <typeparam name="TRow">Entity type</typeparam>
/// <typeparam name="TSaveRequest">Save request type</typeparam>
/// <typeparam name="TSaveResponse">Save response type</typeparam>
public class SaveRequestHandler<TRow, TSaveRequest, TSaveResponse> :
    SaveRequestHandlerBase<TRow, TSaveRequest, TSaveResponse>, ISaveRequestProcessor,
    ISaveHandler<TRow, TSaveRequest, TSaveResponse>
    where TRow : class, IRow, IIdRow, new()
    where TSaveResponse : SaveResponse, new()
    where TSaveRequest : SaveRequest<TRow>, new()
{
    private bool displayOrderFix;

    /// <summary>
    /// Lazy list of behaviors that is activated for this request.
    /// </summary>
    protected Lazy<ISaveBehaviorSync[]> behaviors;

    /// <summary>
    /// Initializes a new instance of the class.
    /// </summary>
    /// <param name="context">Request context</param>
    /// <exception cref="ArgumentNullException"><paramref name="context"/> is <c>null</c>.</exception>
    public SaveRequestHandler(IRequestContext context) : base(context)
    {
        behaviors = new Lazy<ISaveBehaviorSync[]>(() =>
            [.. BehaviorProviderExtensions.AutoWrapBehaviors<ISaveBehavior, ISaveBehaviorAsync, ISaveBehaviorSync>(
                GetBehaviors(), behavior => new AsyncToSyncSaveBehaviorWrapper(behavior))]);
    }

    /// <summary>
    /// Called before executing the insert/update statement
    /// </summary>
    protected virtual void BeforeSave()
    {
        foreach (var behavior in behaviors.Value)
            behavior.OnBeforeSave(this);
    }

    /// <summary>
    /// Called after executing the insert/update statement
    /// </summary>
    protected virtual void AfterSave()
    {
        HandleDisplayOrder(afterSave: true);

        foreach (var behavior in behaviors.Value)
            behavior.OnAfterSave(this);
    }

    /// <summary>
    /// Performs auditing
    /// </summary>
    protected virtual void PerformAuditing()
    {
        foreach (var behavior in behaviors.Value)
            behavior.OnAudit(this);
    }

    /// <summary>
    /// Invokes the passed save action method
    /// </summary>
    /// <param name="action">Save action method</param>
    protected virtual void InvokeSaveAction(Action action)
    {
        try
        {
            action();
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
    protected virtual void ExecuteSave()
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
                    InvokeSaveAction(() =>
                    {
                        if (update.Execute(Connection!, ExpectedRows.ZeroOrOne) != 1)
                            throw DataValidation.ConcurrencyConflictError(Localizer);
                    });
                }
                else if (idField.IndexCompare(Old!, Row, StringComparer.Ordinal) != 0)
                {
                    var update = new SqlUpdate(Row.Table);
                    update.Set(Row);
                    update.Where(idField == new ValueCriteria(idField.AsSqlValue(Old!)));
                    InvokeSaveAction(() => update.Execute(Connection!, ExpectedRows.One));
                }
                // there is nothing to set when only the ID, which is not changed, is assigned, e.g. in a table of IDs
                else if (Row.Fields.Any(x => !ReferenceEquals(x, idField) && Row.IsAssigned(x)))
                {
                    InvokeSaveAction(() => Connection.UpdateById(Row));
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
                InvokeSaveAction(() =>
                {
                    var entityId = Connection.InsertAndGetID(Row);
                    Response.EntityId = entityId;
                    idField.AsInvariant(Row, entityId);
                });
            }
            else
            {
                InvokeSaveAction(() =>
                {
                    Connection.Insert(Row);
                });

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
    protected virtual void HandleDisplayOrder(bool afterSave)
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
                    DisplayOrderHelper.GetNextValue(Connection!, displayOrderRow, filter));
            }
            else
                displayOrderFix = true;
        }
        else if (!afterSave)
        {
            if (NeedsNextDisplayOrder(displayOrderRow))
                displayOrderRow.DisplayOrderField.AsObject(Row,
                    DisplayOrderHelper.GetNextValue(Connection!, displayOrderRow, GetDisplayOrderFilter()));
        }
        else if (afterSave &&
            ((IsCreate && displayOrderFix) ||
             (IsUpdate && displayOrderRow.DisplayOrderField[Old!] != displayOrderRow.DisplayOrderField[Row])))
        {
            DisplayOrderHelper.ReorderValues(
                connection: Connection!,
                row: displayOrderRow,
                filter: GetDisplayOrderFilter(),
                recordID: Row.GetIdField().AsObject(Row),
                newDisplayOrder: displayOrderRow.DisplayOrderField[Row] ?? int.MaxValue,
                hasUniqueConstraint: displayOrderRow.DisplayOrderField.Flags.HasFlag(FieldFlags.Unique));
        }

        // close the gap in the group that the record is moved from
        if (afterSave && IsUpdate && IsDisplayOrderGroupChanged(out var oldFilter))
        {
            DisplayOrderHelper.ReorderValues(Connection!, displayOrderRow, oldFilter,
                hasUniqueConstraint: displayOrderRow.DisplayOrderField.Flags.HasFlag(FieldFlags.Unique));
        }
    }

    /// <summary>
    /// Loads the old entity for an update operation
    /// </summary>
    protected virtual void LoadOldEntity()
    {
        if (!PrepareQuery().GetFirst(Connection))
            throw DataValidation.EntityNotFoundError(Row, GetRequestEntityId(), Localizer);
    }

    /// <summary>
    /// Called just before the response is returned
    /// </summary>
    protected virtual void OnReturn()
    {
        foreach (var behavior in behaviors.Value)
            behavior.OnReturn(this);
    }

    /// <summary>
    /// Prepares the query for selecting old record in an update operation.
    /// </summary>
    /// <returns>The prepared query.</returns>
    protected virtual SqlQuery PrepareQuery()
    {
        var idField = Row.IdField;
        var id = Request.EntityId != null ?
            idField!.ToSqlValue(EntityIdHelper.Convert(idField!, Request.EntityId, Localizer))
            : idField!.AsSqlValue(Row);

        var query = new SqlQuery()
            .Dialect(Connection.GetDialect())
            .From(Old!)
            .SelectTableFields()
            .WhereEqual(idField!, id);

        foreach (var behavior in behaviors.Value)
            behavior.OnPrepareQuery(this, query);

        return query;
    }

    /// <summary>
    /// Processes the save request. This is the entry point for the handler.
    /// </summary>
    /// <param name="unitOfWork">Unit of work</param>
    /// <param name="request">Request</param>
    /// <param name="requestType">Type of request, Create, Update or Auto</param>
    /// <exception cref="ArgumentNullException"><paramref name="unitOfWork"/> or <paramref name="request"/> is <c>null</c>.</exception>
    public TSaveResponse Process(IUnitOfWork unitOfWork, TSaveRequest request,
        SaveRequestType requestType = SaveRequestType.Auto)
    {
        StateBag.Clear();

        UnitOfWork = unitOfWork ?? throw new ArgumentNullException(nameof(unitOfWork));
        Request = request ?? throw new ArgumentNullException(nameof(request));

        Response = new TSaveResponse();

        var succeeded = false;
        try
        {
            var response = ProcessCore(request, requestType);
            succeeded = true;
            return response;
        }
        finally
        {
            behaviors.OnRequestEnd(this, succeeded);
        }
    }

    private TSaveResponse ProcessCore(TSaveRequest request, SaveRequestType requestType)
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
            LoadOldEntity();
        }
        else
            Old = null;

        ValidateRequest();
        SetInternalFields();
        BeforeSave();

        ClearNonTableAssignments();
        ExecuteSave();

        AfterSave();

        PerformAuditing();

        OnReturn();
        return Response;
    }

    /// <summary>
    /// Sets values for internal fields
    /// </summary>
    protected virtual void SetInternalFields()
    {
        HandleDisplayOrder(afterSave: false);

        if (IsCreate)
        {
            SetTrimToEmptyFields();
            SetDefaultValues();
        }

        foreach (var behaviour in behaviors.Value)
            behaviour.OnSetInternalFields(this);
    }

    /// <summary>
    /// Validates the request by checking insert / update permissions.
    /// </summary>
    protected virtual void ValidateRequest()
    {
        ValidatePermissions();

        var editableFields = ValidateEditable();
        ValidateRequired(editableFields);

        if (IsUpdate)
            ValidateIsActive();

        ValidateFieldValues();
        ValidateRequiredWhen();

        if (GetValidationForm() is { } formType)
            ValidateForm(formType);

        foreach (var behavior in behaviors.Value)
            behavior.OnValidateRequest(this);
    }

    /// <summary>
    /// Validates the row by a form, i.e. by what the form checks in the browser that the row doesn't, see
    /// <see cref="FormValidationAttribute"/>. It is called for the form of <see cref="SaveRequestHandlerBase{TRow, TSaveRequest, TSaveResponse}.GetValidationForm"/>,
    /// and can be called for others.
    /// </summary>
    /// <param name="formType">The type of the form.</param>
    /// <exception cref="ValidationError">A field is not valid by the form.</exception>
    protected virtual void ValidateForm(Type formType)
    {
        if (formType is null)
            throw new ArgumentNullException(nameof(formType));

        if (ValidationRules.ValidateObject(Row, CreateFormValidationOptions(formType)) is { } failure)
            throw FormValidationError(failure);
    }

    /// <summary>
    /// Validates the values of the assigned fields by the validation rules of their properties, i.e. their
    /// <see cref="System.ComponentModel.DataAnnotations.ValidationAttribute"/>s, like <see cref="ValidateRangeAttribute"/>, and the ones their other attributes
    /// imply, see <see cref="IImpliesValidation"/>. A rule that is only checked by the forms is skipped.
    /// </summary>
    /// <exception cref="ValidationError">One of the fields has an invalid value</exception>
    protected virtual void ValidateFieldValues()
    {
        foreach (var (field, rules, context) in GetFieldValidations())
        {
            var value = field.AsObject(Row);
            foreach (var rule in rules)
            {
                var error = ValidateFieldValue(field, rule, value, context);
                if (error != null)
                    throw FieldValidationError(field, error);
            }
        }
    }

    /// <summary>
    /// Checks the value of a field by a validation rule.
    /// </summary>
    /// <param name="field">The field.</param>
    /// <param name="rule">The rule.</param>
    /// <param name="value">The value of the field.</param>
    /// <param name="context">The context, of the row, for the field.</param>
    /// <returns>The validation error message, or <c>null</c> if the value is valid.</returns>
    protected virtual string? ValidateFieldValue(Field field, System.ComponentModel.DataAnnotations.ValidationAttribute rule, object? value,
        System.ComponentModel.DataAnnotations.ValidationContext context)
    {
        return ValidationRules.Validate(rule, value, context);
    }

    SaveResponse ISaveRequestProcessor.Process(IUnitOfWork uow, ISaveRequest request, SaveRequestType type)
    {
        return Process(uow, (TSaveRequest)request, type);
    }

    /// <inheritdoc/>
    public TSaveResponse Create(IUnitOfWork uow, TSaveRequest request)
    {
        return Process(uow, request, SaveRequestType.Create);
    }

    /// <inheritdoc/>
    public TSaveResponse Update(IUnitOfWork uow, TSaveRequest request)
    {
        return Process(uow, request, SaveRequestType.Update);
    }
}
