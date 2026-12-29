using System.Collections;
using System.Runtime.CompilerServices;

namespace Serenity.Services;

/// <summary>
/// Abstract base class for list request handlers that share state and
/// mode neutral helper methods between synchronous and asynchronous
/// list request handlers.
/// </summary>
/// <typeparam name="TRow">Entity type</typeparam>
/// <typeparam name="TListRequest">List request type</typeparam>
/// <typeparam name="TListResponse">List response type</typeparam>
/// <remarks>
/// Initializes a new instance of the class.
/// </remarks>
/// <param name="context">Request context</param>
/// <exception cref="ArgumentNullException"><paramref name="context"/> is <c>null</c>.</exception>
public abstract class ListRequestHandlerBase<TRow, TListRequest, TListResponse>(IRequestContext context) : IListRequestHandler
    where TRow : class, IRow, new()
    where TListRequest : ListRequest
    where TListResponse : ListResponse<TRow>, new()
{
    /// <summary>
    /// Set of ignored equality filter entries.
    /// </summary>
    protected HashSet<string>? ignoredEqualityFilters;

    /// <summary>
    /// True if the list handler is in lookup access mode, e.g. it only
    /// allows access to lookup fields.
    /// </summary>
    protected bool lookupAccessMode;

    /// <summary>
    /// Number of rows returned by the executed query before any post-processing
    /// (e.g. <see cref="ProcessEntity"/> dropping rows). Used to compute the
    /// <see cref="ListResponse{T}.More"/> indicator based on the sentinel row rather
    /// than the filtered entity count.
    /// </summary>
    protected int? rowsRead;

    /// <summary>
    /// Gets the list of list behaviors.
    /// </summary>
    protected virtual IEnumerable<IListBehavior> GetBehaviors()
    {
        return Context.Behaviors.Resolve<TRow, IListBehavior>(GetType());
    }

    /// <summary>
    /// Maps a field using IListFieldMappingBehavior's if any
    /// </summary>
    /// <param name="field">Field</param>
    /// <param name="query">Query</param>
    /// <returns>Field itself or mapped field</returns>
    protected abstract string? MapFieldExpression(IField field, SqlQuery query);

    /// <inheritdoc/>
    string? IListRequestHandler.GetMappedExpression(IField field, SqlQuery query) => MapFieldExpression(field, query);

    /// <summary>
    /// Gets the native sort order, which includes name field by default,
    /// unless the row has [SortOrder] attributes.
    /// </summary>
    /// <returns>The native sort order, or <c>null</c> if there is none.</returns>
    protected virtual SortBy[]? GetNativeSort()
    {
        var sortOrders = Row.GetFields().SortOrders;
        if (!sortOrders.IsEmptyOrNull())
            return [.. sortOrders.Select(x => new SortBy(x.Item1.PublicName, x.Item2))];

        var nameField = Row.NameField;
        if (nameField is not null)
            return [new SortBy(nameField.PublicName, false)];

        return null;
    }

    /// <summary>
    /// Converts the field to criteria, using IListFieldMappingBehavior's if any
    /// </summary>
    /// <param name="field">Field</param>
    protected virtual BaseCriteria ToCriteria(IField field)
    {
        if (MapFieldExpression(field, Query) is string expression)
            return new Criteria(field, expression);

        return new Criteria(field);
    }

    /// <summary>
    /// Returns true if the field should be allowed to be selected,
    /// based on is read permission, selectlevel.never flag, and lookup
    /// access mode
    /// </summary>
    /// <param name="field"></param>
    protected virtual bool AllowSelectField(Field field)
    {
        if (field.MinSelectLevel == SelectLevel.Never)
            return false;

        if (field.ReadPermission != null &&
            !Permissions.HasPermission(field.ReadPermission))
            return false;

        if ((field.ReadPermission == null || field.IsReadPermissionInherited) &&
            lookupAccessMode &&
            !field.IsLookup)
            return false;

        // RowFieldsBase protects potentially sensitive fields by name, but IPasswordRow
        // fields may have arbitrary names, so deny them here too unless explicitly annotated.
        if (EntityFieldExtensions.IsSensitiveFieldBasedOnInterfaces(field, Row) &&
            field.GetAttribute<MinSelectLevelAttribute>() == null)
            return false;

        return true;
    }

    /// <summary>
    /// Returns true if the field can be used in a filter, based on its flags,
    /// minimum select level, read permission, and lookup access mode.
    /// </summary>
    /// <param name="field">The field</param>
    protected virtual bool AllowFilterField(Field field) =>
        CriteriaFieldExpressionReplacer.IsFieldFilterAllowed(field, Permissions, lookupAccessMode, Row);

    bool IListRequestHandler.AllowFilterField(Field field) => AllowFilterField(field);

    /// <summary>
    /// Returns true if the field should be allowed to affect sort order.
    /// </summary>
    /// <param name="field">The field</param>
    protected virtual bool AllowSortField(Field field)
    {
        var sortable = field.GetAttribute<SortableAttribute>();
        if (sortable is not null && !sortable.Value)
            return false;

        return AllowSelectField(field);
    }

    /// <summary>
    /// Returns true if the field should be selected, based on
    /// current <see cref="ColumnSelection"/>, field <see cref="MinSelectLevelAttribute"/>,
    /// the field being a not mapped (<see cref="NotMappedAttribute"/>) field, table field,
    /// or a view / expression field.
    /// </summary>
    /// <param name="field">The field</param>
    protected virtual bool ShouldSelectField(Field field)
    {
        if (DistinctFields != null)
            return DistinctFields.Contains(field);

        var mode = field.MinSelectLevel;

        if (mode == SelectLevel.Always)
            return true;

        if (mode == SelectLevel.Auto)
        {
            bool notMapped = (field.Flags & FieldFlags.NotMapped) == FieldFlags.NotMapped;
            if (notMapped)
            {
                // normally not-mapped fields are skipped in SelectFields method, 
                // but some relations like MasterDetailRelation etc. use this method (ShouldSelectFields)
                // to determine if they should populate those fields themselves.
                // so we return here Explicit so that they only populate them if such 
                // fields are explicitly included (e.g. related column is visible)
                mode = SelectLevel.Explicit;
            }
            else if (field.IsLookup)
                mode = SelectLevel.Lookup;
            else
            {
                // assume that non-foreign calculated and reflective fields should be selected in list mode
                bool isForeign = (field.Flags & FieldFlags.Foreign) == FieldFlags.Foreign;
                mode = isForeign ? SelectLevel.Details : SelectLevel.List;
            }
        }

        bool explicitlyExcluded = Request.ExcludeColumns != null &&
            (Request.ExcludeColumns.Contains(field.Name) ||
                (field.PropertyName != null && Request.ExcludeColumns.Contains(field.PropertyName)));

        if (explicitlyExcluded)
            return false;

        bool explicitlyIncluded = !explicitlyExcluded && Request.IncludeColumns != null &&
            (Request.IncludeColumns.Contains(field.Name) ||
                (field.PropertyName != null && Request.IncludeColumns.Contains(field.PropertyName)));

        if (explicitlyIncluded)
            return true;

        var selection = Request.ColumnSelection;
        return selection switch
        {
            ColumnSelection.List => mode <= SelectLevel.List,
            ColumnSelection.KeyOnly => ReferenceEquals(field, Row.IdField) ||
                (field.Flags & FieldFlags.PrimaryKey) == FieldFlags.PrimaryKey,
            ColumnSelection.Details => mode <= SelectLevel.Details,
            ColumnSelection.None => false,
            ColumnSelection.IdOnly => ReferenceEquals(field, Row.IdField),
            ColumnSelection.Lookup => mode <= SelectLevel.Lookup,
            _ => false
        };
    }

    /// <summary>
    /// Returns true if field is included in <see cref="ListRequest.IncludeColumns"/>
    /// </summary>
    /// <param name="field">Field</param>
    protected bool IsIncluded(Field field)
    {
        return Request.IncludeColumns != null &&
            (Request.IncludeColumns.Contains(field.Name) ||
             (field.PropertyName != null && Request.IncludeColumns.Contains(field.PropertyName)));
    }

    /// <summary>
    /// Returns true if field is included in <see cref="ListRequest.IncludeColumns"/>
    /// </summary>
    /// <param name="column">Column</param>
    protected bool IsIncluded(string column)
    {
        return Request.IncludeColumns != null &&
            Request.IncludeColumns.Contains(column);
    }

    /// <summary>
    /// Calls query.Select(field)
    /// </summary>
    /// <param name="query">Query</param>
    /// <param name="field">field</param>
    protected virtual void SelectField(SqlQuery query, Field field)
    {
        if (MapFieldExpression(field, query) is string expression)
        {
            query.EnsureJoinsInExpression(expression);
            query.SelectAs(expression, field);
        }
        else
            query.Select(field);
    }

    /// <summary>
    /// Calls query.Select(field) for all the fields without <see cref="FieldFlags.NotMapped"/>,
    /// and if <see cref="AllowSelectField(Field)"/> and <see cref="ShouldSelectField(Field)"/>
    /// returns true.
    /// </summary>
    /// <param name="query">Query</param>
    protected virtual void SelectFields(SqlQuery query)
    {
        foreach (var field in Row.GetFields())
        {
            if ((field.Flags & FieldFlags.NotMapped) == FieldFlags.NotMapped)
                continue;

            if (AllowSelectField(field) && ShouldSelectField(field))
                SelectField(query, field);
        }
    }

    /// <summary>
    /// Applies the key order which is ID field (<see cref="IIdRow"/>)
    /// </summary>
    /// <param name="query">Query</param>
    protected virtual void ApplyKeyOrder(SqlQuery query)
    {
        if (Row is IIdRow idRow)
            query.OrderBy(idRow.GetIdField());
    }

    /// <summary>
    /// Lets the query read the keys of the page before the columns of its records, see <see cref="SqlQuery.PageByKey"/>.
    /// It is called just before the query is executed. Override it and do nothing if the query of the handler can
    /// have the same ID more than once.
    /// </summary>
    /// <param name="query">Query</param>
    protected virtual void ApplyPageByKey(SqlQuery query)
    {
        if (HandlerSettings.PageByKey &&
            DistinctFields == null &&
            Row is IIdRow idRow &&
            idRow.GetIdField() is { } idField &&
            idField.Flags.HasFlag(FieldFlags.PrimaryKey) &&
            Row.GetFields().PrimaryKeys?.Length == 1)
            query.PageByKey(idField.Expression);
    }

    /// <summary>
    /// Gets the list of quick search fields (<see cref="QuickSearchAttribute"/>) based
    /// on the containsField argument.
    /// </summary>
    /// <param name="containsField">Contains field argument, can be null</param>
    /// <exception cref="ArgumentOutOfRangeException">The containsField has <see cref="SelectLevel.Never" />
    /// or it does not have a <see cref="QuickSearchAttribute"/>
    /// </exception>
    protected virtual IEnumerable<Field> GetQuickSearchFields(string? containsField)
    {
        if (containsField == null)
        {
            var fields = Row.GetFields().Where(x =>
            {
                var attr = x.CustomAttributes.OfType<QuickSearchAttribute>()
                    .FirstOrDefault();

                return attr != null && !attr.IsExplicit && AllowFilterField(x);
            });

            if (!fields.Any())
            {
                var nameField = Row.NameField;
                if (nameField is not null && AllowFilterField(nameField))
                    return [nameField];
            }

            return fields;
        }

        var field = Row.FindFieldByRequestName(containsField);
        if (field is null ||
            !IsQuickSearchableField(field) ||
            !AllowFilterField(field))
        {
            throw new ArgumentOutOfRangeException(nameof(containsField), containsField,
                $"'{containsField}' is not a valid quick search field for {Row.GetType().Name}!");
        }

        return [field];
    }

    private bool IsQuickSearchableField(Field field)
    {
        if (field.CustomAttributes.OfType<QuickSearchAttribute>().Any())
            return true;

        return ReferenceEquals(Row.NameField, field) &&
            !Row.GetFields().Any(x => x.CustomAttributes.OfType<QuickSearchAttribute>().Any());
    }

    /// <summary>
    /// Applies a contains criteria based on containsText, id (if the contains text can be parsed to 
    /// an integer ID), searchType and numericOnly parameters.
    /// </summary>
    /// <param name="field">Search field</param>
    /// <param name="containsText">Contains text</param>
    /// <param name="id">The containsText argument parsed to a long if possible</param>
    /// <param name="searchType">Search type</param>
    /// <param name="numericOnly">True if numeric, e.g. equality to the id is requested</param>
    /// <param name="criteria">Current contains criteria build up from other fields if any.
    /// The result should be returned via this argument.</param>
    /// <param name="orFalse">Should return true from this parameter if this contains criteria
    /// should cause search to return no records</param>
    /// <exception cref="ArgumentOutOfRangeException"><paramref name="searchType"/> is not a supported <see cref="SearchType"/>,
    /// or <paramref name="field"/> is not mapped.</exception>
    protected virtual void AddFieldContainsCriteria(Field field, string containsText, long? id,
        SearchType searchType, bool numericOnly, ref BaseCriteria criteria, ref bool orFalse)
    {
        if (field.Flags.HasFlag(FieldFlags.NotMapped) &&
            MapFieldExpression(field, Query) is not string)
        {
            throw new ArgumentOutOfRangeException(field.PublicName,
                $"Can't apply contains text on field {field.PublicName}");
        }

        if (numericOnly == true && (id == null))
        {
            orFalse = true;
            return;
        }

        bool upper = field is StringField &&
            (searchType == SearchType.Contains || searchType == SearchType.StartsWith) &&
            Connection.GetDialect().IsLikeCaseSensitive;

        switch (searchType)
        {
            case SearchType.Contains:
                criteria |= ToCriteria(field).Contains(containsText, upper);
                break;

            case SearchType.FullTextContains:
                var condition = GetFullTextCondition(containsText);
                if (condition.Length == 0)
                {
                    orFalse = true;
                    return;
                }

                criteria |= new Criteria("CONTAINS(" + (MapFieldExpression(field, Query) ?? field.Expression) + ", " +
                    condition.ToSql(Connection.GetDialect()) + ")");
                break;

            case SearchType.StartsWith:
                criteria |= ToCriteria(field).StartsWith(containsText, upper);
                break;

            case SearchType.Equals:
                if (field is Int32Field)
                {
                    if (id == null || id < int.MinValue || id > int.MaxValue)
                    {
                        orFalse = true;
                        return;
                    }

                    criteria |= ToCriteria(field) == (int)id;
                }
                else if (field is Int16Field)
                {
                    if (id == null || id < short.MinValue || id > short.MaxValue)
                    {
                        orFalse = true;
                        return;
                    }

                    criteria |= ToCriteria(field) == (short)id;
                }
                else if (field is Int64Field)
                {
                    if (id == null)
                    {
                        orFalse = true;
                        return;
                    }

                    criteria |= ToCriteria(field) == id.Value;
                }
                else
                {
                    criteria |= ToCriteria(field) == containsText;
                }
                break;

            default:
                throw new ArgumentOutOfRangeException(nameof(searchType));
        }
    }

    /// <summary>
    /// Gets the full-text search condition for a quick search text. Every word is quoted, as a condition with
    /// more than one word, or with characters like &amp; and ( is a syntax error otherwise. The records should have
    /// words that start with all of them.
    /// </summary>
    /// <param name="containsText">Contains text</param>
    /// <returns>The condition, or an empty string if the text has no words</returns>
    protected virtual string GetFullTextCondition(string containsText)
    {
        return string.Join(" AND ", containsText.Replace('"', ' ')
            .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .Select(x => "\"" + x + "*\""));
    }

    /// <summary>
    /// Applies a field contains criteria to the query by calling 
    /// <see cref="AddFieldContainsCriteria"/>
    /// </summary>
    /// <param name="field">Field</param>
    /// <param name="containsText">Contains text</param>
    /// <param name="id">containsText parsed as a long if possible</param>
    /// <param name="criteria">Current contains criteria build up from other fields if any.
    /// The result should be returned via this argument.</param>
    /// <param name="orFalse">Should return true from this parameter if this contains criteria
    /// should cause search to return no records</param>
    protected virtual void ApplyFieldContainsText(Field field, string containsText, long? id,
        ref BaseCriteria criteria, ref bool orFalse)
    {
        var attr = field.CustomAttributes.OfType<QuickSearchAttribute>().FirstOrDefault();
        var searchType = attr == null ? SearchType.Auto : attr.SearchType;
        var numericOnly = (attr?.NumericOnly) ?? field is Int32Field || field is Int16Field || field is Int64Field;
        if (searchType == SearchType.Auto)
        {
            if (field is Int32Field || field is Int16Field || field is Int64Field)
                searchType = SearchType.Equals;
            else
                searchType = SearchType.Contains;
        }

        AddFieldContainsCriteria(field, containsText, id, searchType, numericOnly,
            ref criteria, ref orFalse);
    }

    /// <summary>
    /// Applies contains text filter to the query
    /// </summary>
    /// <param name="query">Query</param>
    /// <param name="containsText">Contains text</param>
    /// <exception cref="ArgumentOutOfRangeException">There are no quick search fields
    /// (<see cref="QuickSearchAttribute"/></exception>
    protected virtual void ApplyContainsText(SqlQuery query, string? containsText)
    {
        query.ApplyContainsText(containsText, (text, id) =>
        {
            var fields = GetQuickSearchFields(Request.ContainsField.TrimToNull());
            if (fields == null || !fields.Any())
                throw new ArgumentOutOfRangeException(nameof(containsText), "There are no quick search fields defined in " + typeof(TRow).FullName);

            BaseCriteria criteria = Criteria.Empty;

            bool orFalse = false;

            foreach (var field in fields)
                ApplyFieldContainsText(field, text, id, ref criteria, ref orFalse);

            if (orFalse && criteria.IsEmpty)
                criteria |= new Criteria("1 = 0");

            if (!criteria.IsEmpty)
                query.Where(~(criteria));
        });
    }

    /// <summary>
    /// Can be overridden in a derived class to make
    /// some changes in a returned entity just before it gets
    /// added to the Response.Entities list.
    /// </summary>
    /// <param name="row">The row to process.</param>
    /// <returns>The processed row, or <c>null</c> to skip adding it to the response.</returns>
    protected virtual TRow ProcessEntity(TRow row)
    {
        return row;
    }

    /// <summary>
    /// Applies the not deleted filter to the query unless <see cref="ListRequest.IncludeDeleted"/>
    /// is true and the current user has the undelete permission for the row. Rows that do not
    /// use soft delete are always included.
    /// </summary>
    /// <param name="query"></param>
    protected virtual void ApplyIncludeDeletedFilter(SqlQuery query)
    {
        if (!ServiceQueryHelper.UseSoftDelete(Row))
            return;

        if (Request.IncludeDeleted && Permissions.HasPermission(GetUndeletePermission()))
            return;

        query.Where(ServiceQueryHelper.GetNotDeletedCriteria(Row));
    }

    /// <summary>
    /// Gets the permission required to undelete records of the current row type,
    /// e.g. <see cref="UndeletePermissionAttribute"/>, falling back to
    /// <see cref="DeletePermissionAttribute"/>, <see cref="ModifyPermissionAttribute"/>
    /// and <see cref="ReadPermissionAttribute"/>.
    /// </summary>
    protected virtual string GetUndeletePermission()
    {
        var attr = typeof(TRow).GetCustomAttribute<UndeletePermissionAttribute>(true) ??
            typeof(TRow).GetCustomAttribute<DeletePermissionAttribute>(true) ??
            (PermissionAttributeBase?)typeof(TRow).GetCustomAttribute<ModifyPermissionAttribute>(true) ??
            typeof(TRow).GetCustomAttribute<ReadPermissionAttribute>(true);

        return attr?.Permission ?? SpecialPermissionKeys.Deny;
    }

    /// <summary>
    /// Replaces field references, e.g. property names and field name with
    /// their corresponding expression by using the <see cref="CriteriaFieldExpressionReplacer"/>
    /// </summary>
    /// <param name="criteria">Input criteria</param>
    /// <returns>Processed criteria</returns>
    protected virtual BaseCriteria ReplaceFieldExpressions(BaseCriteria criteria)
    {
        return new CriteriaFieldExpressionReplacer(Row,
            permissions: Permissions,
            lookupAccessMode: lookupAccessMode,
            dialect: Connection.GetDialect(),
            toCriteria: ToCriteria,
            allowFilterField: AllowFilterField)
                .Process(criteria);
    }

    /// <summary>
    /// Applies the Request.Criteria to the query if it is not null or empty,
    /// and replaced field references with their corresponding expressions by
    /// calling <see cref="ReplaceFieldExpressions(BaseCriteria)"/>
    /// </summary>
    /// <param name="query"></param>
    protected virtual void ApplyCriteria(SqlQuery query)
    {
        if (Request.Criteria is null ||
            Request.Criteria.IsEmpty)
        {
            return;
        }

        var criteria = ReplaceFieldExpressions(Request.Criteria);

        query.Where(~(criteria));
    }

    /// <summary>
    /// Applies a field equality filter, e.g. one that is passed via Request.EqualityFilter
    /// to the query. It validates field flags like <see cref="FieldFlags.DenyFiltering"/> and
    /// <see cref="FieldFlags.NotMapped"/>, <see cref="SelectLevel.Never"/>, and field read
    /// permissions to check if the field is allowed to be filtered.
    /// </summary>
    /// <param name="query">Query</param>
    /// <param name="field">Field</param>
    /// <param name="value">Equality value. Can be a enumerable for multi value filtering.</param>
    /// <exception cref="ArgumentOutOfRangeException">The field is not allowed to be filtered.</exception>
    protected virtual void ApplyFieldEqualityFilter(SqlQuery query, Field field, object? value)
    {
        if (field.Flags.HasFlag(FieldFlags.NotMapped) || !AllowFilterField(field))
        {
            throw new ArgumentOutOfRangeException(field.PublicName,
                $"Can't apply equality filter on field '{field.PublicName}' for {Row.GetType().Name}!");
        }

        if (value is not string && value is IEnumerable enumerable)
        {
            var values = new List<object>();
            foreach (var val in enumerable)
                values.Add(field.ToSqlValue(field.ConvertValue(val, CultureInfo.InvariantCulture))!);
            if (values.Count > 0)
                query.Where(ToCriteria(field).In(values));
        }
        else
        {
            value = field.ToSqlValue(field.ConvertValue(value, CultureInfo.InvariantCulture))!;
            if (value == null)
                return;
            query.Where(ToCriteria(field) == new ValueCriteria(value));
        }
    }

    /// <summary>
    /// Checks if the equality filter value is empty. It returns true
    /// for null, empty string, or empty IEnumerable.
    /// </summary>
    /// <param name="value">Value to check</param>
    protected bool IsEmptyEqualityFilterValue(object? value)
    {
        if (value == null)
            return true;

        if (value is string str && str.Length == 0)
            return true;

        if (value is not string && value is IEnumerable enumerable &&
            !enumerable.GetEnumerator().MoveNext())
            return true;

        return false;
    }

    /// <summary>
    /// Applies the Request.Equality filter to the query
    /// </summary>
    /// <param name="query">Query</param>
    /// <exception cref="ArgumentOutOfRangeException">A field name in the Request.EqualityFilter
    /// could not be matched with a field in current row</exception>
    protected virtual void ApplyEqualityFilter(SqlQuery query)
    {
        if (Request.EqualityFilter == null)
            return;

        foreach (var pair in Request.EqualityFilter)
        {
            if (ignoredEqualityFilters != null &&
                ignoredEqualityFilters.Contains(pair.Key))
                continue;

            if (IsEmptyEqualityFilterValue(pair.Value))
                continue;

            var field = Row.FindFieldByRequestName(pair.Key) ?? throw new ArgumentOutOfRangeException(pair.Key,
                    string.Format("Can't find field '{0}' in {1} for equality filter.", pair.Key, Row.GetType().Name));
            ApplyFieldEqualityFilter(query, field, pair.Value);
        }
    }

    /// <summary>
    /// Adds the field to the list of ignored equality filters, so that
    /// having this field in the Request.EqualityFilter won't raise an exception
    /// </summary>
    /// <param name="field"></param>
    public void IgnoreEqualityFilter(string field)
    {
        ignoredEqualityFilters ??= new(StringComparer.OrdinalIgnoreCase);
        ignoredEqualityFilters.Add(field);
    }

    /// <summary>
    /// Validates if the user is allowed to query this entity type by checking <see cref="ReadPermissionAttribute"/>
    /// and <see cref="ServiceLookupPermissionAttribute"/> if the request is in lookup access mode.
    /// </summary>
    /// <remarks>
    /// This check is per row type, not per record, so it does not prevent listing records that
    /// belong to other users or tenants. For record level authorization, implement a behavior
    /// that applies the required filter in <see cref="IListBehaviorSync.OnPrepareQuery"/>,
    /// or override this method. See the multitenancy tutorial in Serenity docs.
    /// </remarks>
    protected virtual void ValidatePermissions()
    {
        var permission = typeof(TRow).GetCustomAttribute<ReadPermissionAttribute>(true)?.Permission
            ?? SpecialPermissionKeys.Deny;

        if (Permissions.HasPermission(permission))
            return;

        var lookupPermission = typeof(TRow).GetCustomAttribute<ServiceLookupPermissionAttribute>()?.Permission;
        if (!string.IsNullOrEmpty(lookupPermission) &&
            Permissions.HasPermission(lookupPermission))
        {
            lookupAccessMode = true;
            return;
        }

        Permissions.ValidatePermission(permission, Localizer);
    }

    /// <summary>
    /// Gets the request handler settings (default / maximum page size). The default
    /// implementation reads them from an <see cref="IHasHandlerSettings"/> capable request
    /// context, falling back to <see cref="RequestHandlerSettings.Default"/> (no limits).
    /// Override to return different settings per request / entity, e.g. a limited page size
    /// for public access and unlimited for administrators (see
    /// <see cref="RequestHandlerSettings.With"/>).
    /// </summary>
    /// <returns>Request handler settings.</returns>
    protected virtual RequestHandlerSettings GetHandlerSettings()
    {
        return (Context as IHasHandlerSettings)?.HandlerSettings ?? RequestHandlerSettings.Default;
    }

    /// <summary>
    /// Gets the request handler settings (default / maximum page size), as returned by
    /// <see cref="GetHandlerSettings"/>.
    /// </summary>
    public RequestHandlerSettings HandlerSettings => GetHandlerSettings();

    /// <summary>
    /// Validates the request paging values and builds the effective
    /// <see cref="ListRequestPagingParams"/> for the current request. Negative skip / take
    /// values are rejected as a validation error, while larger values are clamped to
    /// <see cref="RequestHandlerSettings.MaxPageSize"/> so that the response can report the
    /// applied take. Paging limits are skipped when the request suppresses them (see
    /// <see cref="RequestHandlerExtensions.SuppressPagingLimits{TRequest}"/>). The returned
    /// params also carry <see cref="ListRequest.ExcludeTotalCount"/>, <see cref="ListRequest.IncludeMore"/>
    /// and <see cref="RequestHandlerSettings.ExcludeTotalCountByDefault"/>, forcing
    /// <see cref="ListRequest.ExcludeTotalCount"/> when the query has distinct fields.
    /// </summary>
    /// <returns>The effective paging parameters.</returns>
    /// <exception cref="ValidationError">Skip or take is negative.</exception>
    protected virtual ListRequestPagingParams GetPagingParams()
    {
        // with no entities wanted, one row is enough to get the total count
        var skip = Request.ExcludeEntities ? 0 : Request.Skip;
        var take = Request.ExcludeEntities ? 1 : Request.Take;

        if (skip < 0)
            throw DataValidation.ArgumentOutOfRange(nameof(ListRequest.Skip), Localizer);

        if (take < 0)
            throw DataValidation.ArgumentOutOfRange(nameof(ListRequest.Take), Localizer);

        return new ListRequestPagingParams
        {
            Skip = skip,
            Take = take,
            ExcludeTotalCount = DistinctFields != null ? true : Request.ExcludeTotalCount,
            IncludeMore = Request.IncludeMore,
            ExcludeTotalCountByDefault = HandlerSettings.ExcludeTotalCountByDefault
        }.ApplyPagingLimits(HandlerSettings, Request.IsPagingLimitsSuppressed());
    }

    /// <summary>
    /// Creates a query instance with the dialect for current connection.
    /// </summary>
    protected virtual SqlQuery CreateQuery()
    {
        return new SqlQuery()
            .Dialect(Connection.GetDialect())
            .From(Row);
    }

    /// <summary>
    /// Applies a sort order to the query
    /// Fields with read permissions the user does not have are ignored.
    /// </summary>
    /// <param name="query">Query</param>
    /// <param name="sortBy">Sort order</param>
    protected virtual void ApplySortBy(SqlQuery query, SortBy sortBy)
    {
        // spaces are trimmed below too
        var field = Row.FindFieldByRequestName(sortBy.Field.TrimToNull());

        if (field is not null)
        {
            if (field.Flags.HasFlag(FieldFlags.NotMapped))
                return;

            if (!AllowSortField(field))
                return;

            // SELECT DISTINCT requires the ORDER BY items to be in the select list, where a mapped field has its mapped
            // expression, e.g. its translation. It is sorted by its alias there, as SQL Server does not accept the
            // expression itself when it has a subquery.
            if (!Request.DistinctFields.IsEmptyOrNull() &&
                MapFieldExpression(field, query) is not null)
            {
                query.OrderByFirst(Connection.GetDialect().QuoteColumnAlias(field.ColumnAlias), sortBy.Descending);
                return;
            }
        }

        query.ApplySort(field?.PublicName ?? sortBy.Field, sortBy.Descending);
    }

    /// <summary>
    /// Applies the Request.Sort order to the query. Sorts by <see cref="GetNativeSort"/>
    /// if no sort columns are passed, or the list is empty.
    /// </summary>
    /// <param name="query">Query</param>
    protected virtual void ApplySort(SqlQuery query)
    {
        var sortByList = Request.Sort;

        if (sortByList == null || sortByList.Length == 0)
            sortByList = GetNativeSort();

        if (sortByList != null)
            for (var i = sortByList.Length - 1; i >= 0; i--)
            {
                var sortBy = sortByList[i];
                ApplySortBy(query, sortBy);
            }
    }

    /// <summary>
    /// Gets an array of distinct fields by checking Request.DistinctFields. It might be 
    /// different than the passed list, if the list contains an invalid field or a field
    /// that is not allowed to be selected, like <see cref="FieldFlags.NotMapped"/> and
    /// <see cref="SelectLevel.Never"/> etc.
    /// </summary>
    public Field[]? GetDistinctFields()
    {
        if (!Request.DistinctFields.IsEmptyOrNull())
        {
            var result = new List<Field>();
            var sorts = new List<SortBy>();
            var used = new HashSet<int>();
            foreach (var x in Request.DistinctFields!)
            {
                var field = string.IsNullOrEmpty(x?.Field) ? null : Row.FindFieldByRequestName(x.Field);

                // if any of fields are invalid, return an empty array to avoid errors
                if (field is null)
                    return [];

                // only the first one of a repeated field
                if (!used.Add(field.Index))
                    continue;

                if ((field.Flags & FieldFlags.NotMapped) == FieldFlags.NotMapped ||
                    !AllowSelectField(field))
                    return [];

                result.Add(field);
                sorts.Add(x!);
            }

            Query.Distinct(true);
            for (var i = sorts.Count - 1; i >= 0; i--)
                ApplySortBy(Query, sorts[i]);

            return [.. result];
        }

        return null;
    }

    /// <summary>
    /// Gets the two level cache from the request context.
    /// </summary>
    public ITwoLevelCache Cache => Context.Cache;

    private InvalidOperationException PropertyReadError([CallerMemberName] string? property = default)
    {
        return new InvalidOperationException($"Error reading '{property}' of {GetType().Name}. The handler has not been initialized.");
    }

    /// <summary>
    /// Gets the request context.
    /// </summary>
    public IRequestContext Context { get; } = context ?? throw new ArgumentNullException(nameof(context));

    /// <summary>
    /// Gets the localizer from the request context.
    /// </summary>
    public ITextLocalizer Localizer => Context.Localizer;

    /// <summary>
    /// Gets the permission service from the request context.
    /// </summary>
    public IPermissionService Permissions => Context.Permissions;

    /// <summary>
    /// Gets the current user from the request context.
    /// </summary>
    public ClaimsPrincipal? User => Context.User;

    /// <summary>
    /// Gets the list of distinct fields.
    /// </summary>
    public Field[]? DistinctFields { get; protected set; }

    /// <summary>
    /// Gets the current connection.
    /// </summary>
    public IDbConnection Connection { get => field ?? throw PropertyReadError(); protected set; }

    /// <summary>
    /// Gets the select query.
    /// </summary>
    public SqlQuery Query { get => field ?? throw PropertyReadError(); protected set; }

    /// <summary>
    /// Gets the entity used for querying / metadata lookup.
    /// </summary>
    public TRow Row { get => field ?? throw PropertyReadError(); protected set; }

    /// <summary>
    /// Gets the request object.
    /// </summary>
    public TListRequest Request { get => field ?? throw PropertyReadError(); protected set; }

    /// <summary>
    /// Gets the response object.
    /// </summary>
    public TListResponse Response { get => field ?? throw PropertyReadError(); protected set; }

    /// <summary>
    /// A state bag for behaviors to preserve state among their methods.
    /// It will be cleared before each request, e.g. Process call.
    /// </summary>
    public IDictionary<string, object?> StateBag { get; } = new Dictionary<string, object?>();

    /// <summary>
    /// Gets why the handler is being executed, e.g. <see cref="ListExecutionMode.QueryCapture"/>
    /// while it is only building its query for a CaptureQuery call.
    /// </summary>
    public ListExecutionMode ExecutionMode { get; protected set; }

    IRow IListRequestHandler.Row => Row;
    ListRequest IListRequestHandler.Request => Request;
    IListResponse IListRequestHandler.Response => Response;
    bool IListRequestHandler.AllowSelectField(Field field) { return AllowSelectField(field); }
    bool IListRequestHandler.ShouldSelectField(Field field) { return ShouldSelectField(field); }
}
