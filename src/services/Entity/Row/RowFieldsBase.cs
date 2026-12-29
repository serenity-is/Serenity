using Serenity.Reflection;
using System.Collections.ObjectModel;
using System.Diagnostics.CodeAnalysis;
using System.Linq.Expressions;
using System.Reflection.Emit;
using System.Runtime.CompilerServices;

namespace Serenity.Data;

/// <summary>
/// Base class for row fields collection
/// </summary>
/// <seealso cref="Collection{Field}" />
/// <seealso cref="IAlias" />
/// <seealso cref="IHaveJoins" />
public partial class RowFieldsBase : Collection<Field>, IAlias, IHaveJoins, IHasDialect
{
    internal Dictionary<string, Field> byName;
    internal Dictionary<string, Field> byPropertyName;
    internal Dictionary<Type, Field[]>? byAttribute;
    internal Field? idField;
    internal Field[]? primaryKeys;
    internal Field? nameField;
    internal Tuple<Field, bool>[]? sortOrders;
    internal volatile bool isInitialized;
    internal string fieldPrefix;
    internal Dictionary<string, Join> joins;
    internal string? localTextPrefix;
    internal PropertyChangedEventArgs[]? propertyChangedEventArgs;
    internal Func<IRow>? rowFactory;
    internal Type? rowType;
    internal IAnnotatedType? annotations;
    internal ISqlDialect? dialect;
    internal UserEntityOptions? userEntityOptions;
    internal string? moduleIdentifier;
    internal string? connectionKey;
    internal string? generationKey;
    internal object initializeLock;
    internal string? database;
    internal string? schema;
    internal string? tableOnly;
    internal string? tableName;
    private readonly string? explicitTableName;
    internal string alias;
    internal string aliasDot;
    internal bool aliasLocked;

    private static readonly ConcurrentDictionary<Type, Type> fieldValueTypeCache = new();

    /// <summary>
    /// Field names that are potentially sensitive (e.g. password hash, secret, API key,
    /// 2FA data), and thus should not be selected, filtered, sorted, inserted or updated
    /// by default unless the developer explicitly allows it via the corresponding attributes.
    /// This is a name based heuristic: rows implementing interfaces like
    /// <see cref="IPasswordRow"/> are additionally protected in request handlers, as their
    /// sensitive fields may have arbitrary names.
    /// </summary>
    public static readonly IReadOnlySet<string> PotentiallySensitiveFieldNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "Password",
        "PasswordHash",
        "PasswordSalt",
        "OldPassword",
        "NewPassword",
        "Pass",
        "Secret",
        "SecretKey",
        "ClientSecret",
        "ApiKey",
        "PrivateKey",
        "AccessToken",
        "RefreshToken",
        "Token",
        "SecurityStamp",
        "AuthenticatorKey",
        "TwoFactorSecret",
        "TwoFactorData",
        "TwoFactorUserData",
        "2FASecret",
        "2FAData",
        "2FAUserData",
        "RecoveryCode",
        "ConnectionString",
        "password_hash",
        "password_salt",
        "old_password",
        "new_password",
        "secret_key",
        "client_secret",
        "api_key",
        "private_key",
        "access_token",
        "refresh_token",
        "security_stamp",
        "authenticator_key",
        "two_factor_secret",
        "two_factor_data",
        "two_factor_user_data",
        "2fa_secret",
        "2fa_data",
        "2fa_user_data",
        "recovery_code",
        "connection_string"
    };

    /// <summary>
    /// Initializes a new instance of the <see cref="RowFieldsBase"/> class.
    /// </summary>
    /// <param name="tableName">Name of the table.</param>
    /// <param name="fieldPrefix">The field prefix.</param>
    protected RowFieldsBase(string? tableName = null, string fieldPrefix = "")
    {
        this.tableName = tableName;
        this.explicitTableName = tableName;
        alias = "T0";
        aliasDot = "T0.";
        this.fieldPrefix = fieldPrefix;
        byName = new(StringComparer.OrdinalIgnoreCase);
        byPropertyName = new(StringComparer.OrdinalIgnoreCase);
        joins = new(StringComparer.OrdinalIgnoreCase);
        initializeLock = new object();

        DetermineRowType();
        DetermineConnectionKey();
        DetermineTableName(new DialectExpressionSelector(SqlSettings.DefaultDialect));
        DetermineModuleIdentifier();
        DetermineLocalTextPrefix();

        CreateGeneratedFields();
    }

    /// <summary>
    /// Should be only used by row source generator to create field objects it generated
    /// </summary>
    protected virtual void CreateGeneratedFields()
    {
    }

    private void DetermineRowType()
    {
        var fieldsType = GetType();
        if (!fieldsType.IsNested)
            throw new InvalidProgramException(string.Format(
                "RowFields type {0} must be a nested type!", fieldsType.Name));

        rowType = fieldsType.DeclaringType;
        if (!typeof(IRow).IsAssignableFrom(rowType) ||
            rowType.IsInterface)
            throw new InvalidProgramException(string.Format(
                "RowFields {0}'s declaring row type {1} must be a subclass of Row!", fieldsType.Name, rowType!.Name));

        var constructor = rowType.GetConstructors().FirstOrDefault(x => x.GetParameters().Length == 1 &&
            typeof(RowFieldsBase).IsAssignableFrom(x.GetParameters()[0].ParameterType));

        // Compile the row constructor once instead of calling Activator.CreateInstance
        // for every materialized row.
        if (constructor != null)
        {
            var fieldsParameter = Expression.Parameter(typeof(RowFieldsBase), "fields");
            var newRow = Expression.New(constructor,
                Expression.Convert(fieldsParameter, constructor.GetParameters()[0].ParameterType));
            var factory = Expression.Lambda<Func<RowFieldsBase, IRow>>(newRow, fieldsParameter).Compile();
            rowFactory = () => factory(this);
        }
        else
        {
            rowFactory = Expression.Lambda<Func<IRow>>(Expression.New(rowType)).Compile();
        }
    }

    private void DetermineTableName(DialectExpressionSelector expressionSelector)
    {
        var attr = expressionSelector.GetBestMatch(rowType!.GetCustomAttributes<TableNameAttribute>(),
            x => x.Dialect);

        if (explicitTableName != null)
        {
            if (attr != null && string.Compare(explicitTableName, attr.Name, StringComparison.OrdinalIgnoreCase) != 0)
                throw new InvalidProgramException(string.Format(
                    "Tablename in row type {0} can't be overridden by attribute!",
                        rowType!.Name));
            tableName = explicitTableName;
        }
        else if (attr != null)
        {
            tableName = attr.Name;
        }
        else
        {

            var name = rowType!.Name;
            if (name.EndsWith("Row", StringComparison.Ordinal))
                name = name[0..^3];

            tableName = name;
        }

        tableOnly = ParseDatabaseAndSchema(tableName, out database, out schema);
    }

    /// <summary>
    /// Parses the database and schema.
    /// </summary>
    /// <param name="tableName">Name of the table.</param>
    /// <param name="database">The database.</param>
    /// <param name="schema">The schema.</param>
    /// <returns></returns>
    public static string? ParseDatabaseAndSchema(string tableName,
        out string? database, out string? schema)
    {
        database = null;
        schema = null;

        if (tableName == null)
            return null;

        var idx1 = tableName.IndexOf('.');
        if (idx1 < 0)
            return tableName;

        var idx2 = tableName.IndexOf('.', idx1 + 1);
        if (idx2 < 0)
        {
            schema = tableName[..idx1];
            return tableName[(idx1 + 1)..];
        }

        database = tableName[..idx1];
        schema = tableName.Substring(idx1 + 1, idx2 - idx1 - 1);
        return tableName[(idx2 + 1)..];
    }

    private void DetermineConnectionKey()
    {
        var connectionKeyAttr = rowType!.GetCustomAttribute<ConnectionKeyAttribute>();
        if (connectionKeyAttr != null)
            connectionKey = connectionKeyAttr.Value;
        else
            connectionKey = DefaultConnectionAttribute.Key;
    }

    private void DetermineModuleIdentifier()
    {
        var moduleAttr = rowType!.GetCustomAttribute<ModuleAttribute>();
        if (moduleAttr != null)
            moduleIdentifier = moduleAttr.Value;
        else
        {
            var ns = rowType!.Namespace ?? "";

            if (ns.EndsWith(".Entities", StringComparison.Ordinal))
                ns = ns[0..^9];

            var idx = ns.IndexOf('.');
            if (idx >= 0)
                ns = ns[(idx + 1)..];

            moduleIdentifier = ns;
        }
    }

    private void DetermineLocalTextPrefix()
    {
        if (localTextPrefix != null)
            return;

        var localTextPrefixAttr = rowType!.GetCustomAttribute<LocalTextPrefixAttribute>();
        if (localTextPrefixAttr != null)
        {
            localTextPrefix = localTextPrefixAttr.Value;
            return;
        }

        localTextPrefix = RowIdentifier;
    }

    /// <summary>
    /// Returns true if the property name or column name is one of the
    /// <see cref="PotentiallySensitiveFieldNames"/> (optionally bracketed).
    /// </summary>
    private static bool IsPotentiallySensitiveField(string? propertyName, string? columnName)
    {
        return IsPotentiallySensitiveFieldName(propertyName) ||
            IsPotentiallySensitiveFieldName(columnName);
    }

    private static bool IsPotentiallySensitiveFieldName(string? name)
    {
        if (string.IsNullOrEmpty(name))
            return false;

        if (PotentiallySensitiveFieldNames.Contains(name))
            return true;

        if (name[0] != '[' && !char.IsWhiteSpace(name[0]))
            return false;

        var unbracketed = name.Trim();
        if (unbracketed.Length >= 2 && unbracketed[0] == '[' && unbracketed[^1] == ']')
            unbracketed = unbracketed[1..^1];

        return PotentiallySensitiveFieldNames.Contains(unbracketed);
    }

    private void GetRowFieldsAndProperties(
        out Dictionary<string, FieldInfo> rowFields,
        out Dictionary<string, IPropertyInfo> rowProperties)
    {
        rowFields = new(StringComparer.OrdinalIgnoreCase);
        rowProperties = new(StringComparer.Ordinal);

        var members = rowType!.GetMembers(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance);
        foreach (var member in members)
        {
            var fi = member as FieldInfo;
            if (fi != null)
                rowFields[fi.Name] = fi;
            else
            {
                var pi = member as PropertyInfo;
                if (pi != null)
                {
                    rowProperties[pi.Name] = annotations != null ?
                        annotations.GetAnnotatedProperty(pi) : new WrappedProperty(pi);
                }
            }
        }
    }

    private static LocalText? CreateDisplayCaption(DisplayNameAttribute? display, string autoTextKey)
    {
        if (display is null)
            return null;

        var text = display.DisplayName;
        var resolved = LocalText.ResolveFromAttribute(display, text, autoTextKey);
        if (display is IHasTextKey hasTextKey)
            return new LocalText(string.IsNullOrEmpty(hasTextKey.TextKey) ? text : hasTextKey.TextKey);

        if (resolved.IsKey)
            return new LocalText(resolved.Key ?? resolved.Text);

        return new LocalText(text);
    }

    /// <summary>
    /// Afters the initialize.
    /// </summary>
    protected virtual void AfterInitialize()
    {
    }

    /// <summary>
    /// Gets the type of the field to create when a Field member is null. This can be overridden to provide custom field types for specific properties,
    /// especially when the field's type is Field, which is abstract and cannot be instantiated directly. By default, it returns the field's declared type.
    /// </summary>
    /// <param name="fieldInfo">The field information.</param>
    /// <param name="property">The property information.</param>
    /// <returns>The type of the field to create. Return a subclass of Field, or this field will be skipped.</returns>
    protected virtual Type? GetFieldTypeToCreate(FieldInfo fieldInfo, IPropertyInfo? property)
    {
        if (fieldInfo.FieldType == typeof(Field) && property?.GetAttribute<UserIdFieldTypeAttribute>() is not null)
            return userEntityOptions?.IdFieldType ?? typeof(Int32Field);

        return fieldInfo.FieldType;
    }

    /// <summary>
    /// Initializes the specified annotations.
    /// </summary>
    /// <param name="annotations">The annotations.</param>
    /// <param name="dialect">The dialect.</param>
    /// <param name="userEntityOptions">The user entity options.</param>
    /// <exception cref="ArgumentNullException">dialect</exception>
    /// <exception cref="InvalidProgramException">
    /// </exception>
    public void Initialize(IAnnotatedType? annotations, ISqlDialect dialect, UserEntityOptions? userEntityOptions)
    {
        if (isInitialized)
            return;

        lock (initializeLock)
        {
            if (isInitialized)
                return;

            this.annotations = annotations;
            this.userEntityOptions = userEntityOptions;
            GetRowFieldsAndProperties(out Dictionary<string, FieldInfo> rowFields, out Dictionary<string, IPropertyInfo> rowProperties);

            this.dialect = dialect ?? throw new ArgumentNullException(nameof(dialect));
            var expressionSelector = new DialectExpressionSelector(dialect);

            var rowCustomAttributes = rowType!.GetCustomAttributes().ToList();

            var rowComparer = rowType!.GetCustomAttribute<ComparerAttribute>()?.ToStringComparer();

            DetermineTableName(expressionSelector);

            var fieldsReadPerm = rowType!.GetCustomAttribute<FieldReadPermissionAttribute>();
            if (fieldsReadPerm != null && !fieldsReadPerm.ApplyToLookups)
                fieldsReadPerm = null; // ignore as need to specially handle in initialize

            PermissionAttributeBase? fieldsModifyPerm = rowType!.GetCustomAttribute<FieldModifyPermissionAttribute>();
            PermissionAttributeBase? fieldsInsertPerm = rowType!.GetCustomAttribute<FieldInsertPermissionAttribute>();
            PermissionAttributeBase? fieldsUpdatePerm = rowType!.GetCustomAttribute<FieldUpdatePermissionAttribute>();

            foreach (var fieldInfo in GetType().GetFields(BindingFlags.Instance | BindingFlags.Public))
            {
                if (fieldInfo.FieldType != typeof(Field) &&
                    !fieldInfo.FieldType.IsSubclassOf(typeof(Field)))
                    continue;

                var field = (Field?)fieldInfo.GetValue(this);

                if (!rowProperties.TryGetValue(fieldInfo.Name, out IPropertyInfo? property))
                    property = null;

                var fieldType = fieldInfo.FieldType;
                if (field is null)
                {
                    fieldType = GetFieldTypeToCreate(fieldInfo, property);
                    if (fieldType is null ||
                        !fieldType.IsSubclassOf(typeof(Field)) ||
                         fieldType.IsAbstract)
                        continue;
                }

                ColumnAttribute? column = null;
                DisplayNameAttribute? display = null;
                SizeAttribute? size = null;
                BaseExpressionAttribute? expression = null;
                ScaleAttribute? scale = null;
                MinSelectLevelAttribute? selectLevel = null;
                ForeignKeyAttribute? foreignKey = null;
                LeftJoinAttribute? leftJoin = null;
                InnerJoinAttribute? innerJoin = null;
                DefaultValueAttribute? defaultValue = null;
                TextualFieldAttribute? textualField = null;
                DateTimeKindAttribute? dateTimeKind = null;
                SortableAttribute? sortable = null;
                FilterableAttribute? filterableAttr = null;
                NotMappedAttribute? notMappedAttr = null;
                List<Attribute>? extraAttrs = null;

                PermissionAttributeBase? readPermission;
                PermissionAttributeBase? ownReadPermission = null;
                string? originReadPermission = null;
                PermissionAttributeBase? insertPermission;
                PermissionAttributeBase? updatePermission;

                FieldFlags addFlags = 0;
                FieldFlags removeFlags = 0;

                OriginPropertyDictionary? propertyDictionary = null;

                if (property != null)
                {
                    var origin = property.GetAttribute<OriginAttribute>();

                    column = property.GetAttribute<ColumnAttribute>();
                    display = property.GetAttribute<DisplayNameAttribute>();
                    size = property.GetAttribute<SizeAttribute>();

                    var expressions = property.GetAttributes<BaseExpressionAttribute>();
                    if (expressions.Any())
                    {
                        try
                        {
                            expression = expressionSelector.GetBestMatch(expressions, x => x is ExpressionAttribute exp ? exp.Dialect : null);
                        }
                        catch (AmbiguousMatchException ex)
                        {
                            throw new AmbiguousMatchException(string.Format(
                                "Error while determining expression for row type {0}, property '{1}'",
                                rowType!.FullName, property.Name), ex);
                        }
                    }

                    scale = property.GetAttribute<ScaleAttribute>();
                    selectLevel = property.GetAttribute<MinSelectLevelAttribute>();
                    foreignKey = property.GetAttribute<ForeignKeyAttribute>();

                    try
                    {
                        leftJoin = expressionSelector.GetBestMatch(
                            property.GetAttributes<LeftJoinAttribute>()
                                .Where(x => x.ToTable == null && x.OnCriteria == null),
                            x => x.Dialect);

                        innerJoin = expressionSelector.GetBestMatch(
                            property.GetAttributes<InnerJoinAttribute>()
                                .Where(x => x.ToTable == null && x.OnCriteria == null),
                            x => x.Dialect);
                    }
                    catch (AmbiguousMatchException ex)
                    {
                        throw new AmbiguousMatchException(string.Format(
                            "Error while determining join attributes for row type {0}, property '{1}'",
                                rowType!.FullName, property.Name), ex);
                    }

                    defaultValue = property.GetAttribute<DefaultValueAttribute>();
                    textualField = property.GetAttribute<TextualFieldAttribute>();
                    dateTimeKind = property.GetAttribute<DateTimeKindAttribute>();
                    sortable = property.GetAttribute<SortableAttribute>();
                    filterableAttr = property.GetAttribute<FilterableAttribute>();
                    ownReadPermission = property.GetAttribute<ReadPermissionAttribute>();
                    readPermission = ownReadPermission ?? fieldsReadPerm;
                    // what the property has comes before the defaults of the row
                    var modifyPermission = property.GetAttribute<ModifyPermissionAttribute>();
                    insertPermission = property.GetAttribute<InsertPermissionAttribute>() ?? modifyPermission ??
                        fieldsInsertPerm ?? fieldsModifyPerm ?? readPermission;
                    updatePermission = property.GetAttribute<UpdatePermissionAttribute>() ?? modifyPermission ??
                        fieldsUpdatePerm ?? fieldsModifyPerm ?? readPermission;

                    var isOriginSensitive = false;

                    if (origin != null)
                    {
                        propertyDictionary ??= OriginPropertyDictionary.GetPropertyDictionary(rowType!, userEntityOptions);
                        try
                        {
                            if (!expressions.Any() && expression == null)
                                expression = new ExpressionAttribute(propertyDictionary.OriginExpression(
                                    property.Name, origin, expressionSelector, "", rowCustomAttributes));

                            display ??= propertyDictionary.OriginDisplayName(
                                    property.Name, origin, expressionSelector);

                            size ??= propertyDictionary.OriginAttribute<SizeAttribute>(
                                    property.Name, expressionSelector);

                            scale ??= propertyDictionary.OriginAttribute<ScaleAttribute>(
                                    property.Name, expressionSelector);

                            // a joined field is as protected as its source, unless it has its own attributes
                            if (ownReadPermission is null)
                                originReadPermission = propertyDictionary.OriginReadPermission(property.Name, expressionSelector);

                            foreach (var originProperty in propertyDictionary.OriginProperties(property.Name, expressionSelector))
                            {
                                if (selectLevel is not null || isOriginSensitive)
                                    continue;

                                if (originProperty.GetPropertyAttribute<MinSelectLevelAttribute>() is { } originLevel)
                                {
                                    if (originLevel.Value != SelectLevel.Never)
                                        break;

                                    selectLevel = originLevel;
                                    (extraAttrs ??= []).Add(originLevel);
                                }
                                else
                                    isOriginSensitive = IsPotentiallySensitiveField(originProperty.Name,
                                        originProperty.GetPropertyAttribute<ColumnAttribute>()?.Name);
                            }
                        }
                        catch (OriginRecursionException)
                        {
                            throw new InvalidProgramException(string.Format(
                                "Infinite recursion detected while determining origins " +
                                "for property '{0}' on row type '{1}'",
                                property.Name, rowType!.FullName));
                        }
                    }

                    var insertable = property.GetAttribute<InsertableAttribute>();
                    var updatable = property.GetAttribute<UpdatableAttribute>();

                    notMappedAttr = property.GetAttribute<NotMappedAttribute>() ??
                        fieldType.GetCustomAttribute<NotMappedAttribute>();

                    // Fields whose names look like they may hold sensitive data (e.g. password hash,
                    // secret, API key, 2FA data) should not be selected, filtered, sorted, inserted
                    // or updated by default. Otherwise, forgetting a [MinSelectLevel(Never)],
                    // [Insertable(false)] or [Updatable(false)] annotation would leak such data in
                    // retrieve/list responses, or allow clients to mass assign them.
                    // We synthesize the equivalent attributes (only when the developer did not
                    // specify one explicitly) and add them to extraAttrs so that they also end up
                    // in the field's CustomAttributes, keeping the field metadata self describing.
                    var isSensitive = isOriginSensitive || IsPotentiallySensitiveField(property.Name, column?.Name);
                    if (isSensitive)
                    {
                        if (selectLevel == null)
                        {
                            // never select sensitive fields (not even in Details mode)
                            selectLevel = new MinSelectLevelAttribute(SelectLevel.Never);
                            (extraAttrs ??= []).Add(selectLevel);
                        }

                        if (sortable == null)
                        {
                            // don't allow sorting by sensitive fields, as it could reveal their values
                            sortable = new SortableAttribute(false);
                            (extraAttrs ??= []).Add(sortable);
                        }

                        if (filterableAttr == null)
                        {
                            // don't allow filtering by sensitive fields, as it could reveal their values
                            filterableAttr = new FilterableAttribute(false);
                            (extraAttrs ??= []).Add(filterableAttr);
                        }

                        if (notMappedAttr == null)
                        {
                            // only mapped columns should be made non insertable/updatable. NotMapped
                            // fields (e.g. password / password confirm inputs) are client side only
                            // and must stay settable, or such input flows would break.
                            if (insertable == null)
                            {
                                insertable = new InsertableAttribute(false);
                                (extraAttrs ??= []).Add(insertable);
                            }

                            if (updatable == null)
                            {
                                updatable = new UpdatableAttribute(false);
                                (extraAttrs ??= []).Add(updatable);
                            }
                        }
                    }

                    // A [Filterable(false)] / [NotFilterable] field is also marked with the
                    // DenyFiltering flag so it cannot be filtered server side, whether or not it
                    // matched the sensitive field name heuristic above. [Filterable(true)] clears it.
                    if (filterableAttr != null)
                    {
                        if (filterableAttr.Value)
                            addFlags &= ~FieldFlags.DenyFiltering;
                        else
                            addFlags |= FieldFlags.DenyFiltering;
                    }

                    if (insertable != null && !insertable.Value)
                        removeFlags |= FieldFlags.Insertable;

                    if (updatable != null && !updatable.Value)
                        removeFlags |= FieldFlags.Updatable;

                    foreach (var attr in property.GetAttributes<SetFieldFlagsAttribute>())
                    {
                        addFlags |= attr.Add;
                        removeFlags |= attr.Remove;
                    }
                }
                else
                {
                    readPermission = fieldsReadPerm;
                    insertPermission = fieldsInsertPerm ?? fieldsModifyPerm ?? fieldsReadPerm;
                    updatePermission = fieldsUpdatePerm ?? fieldsModifyPerm ?? fieldsReadPerm;
                }

                if (fieldType.GetCustomAttribute<NotMappedAttribute>() != null)
                    addFlags |= FieldFlags.NotMapped;

                if (field is null)
                {
                    if (property == null)
                    {
                        throw new InvalidProgramException(string.Format(
                            "Field {0} in type {1} is null and has no corresponding property in entity!",
                                fieldInfo.Name, rowType!.Name));
                    }

                    object?[] prm =
                    [
                        this, // owner
                        column == null ? property.Name : (column.Name.TrimToNull() ?? property.Name),
                        display != null ? new LocalText(display.DisplayName) : null,
                        size != null ? size.Value : 0,
                        (FieldFlags.Default & ~removeFlags) | addFlags,
                        null,
                        null,
                    ];
                    if (rowFields.TryGetValue("_" + property.Name, out FieldInfo? storage) ||
                        rowFields.TryGetValue("m_" + property.Name, out storage) ||
                        rowFields.TryGetValue(property.Name, out storage))
                    {
                        if (fieldInfo.FieldType == typeof(Field) && storage.FieldType == typeof(object))
                        {
                            var valueType = GetFieldValueType(fieldType);
                            prm[5] = CreateFieldGetMethod(storage, valueType);
                            prm[6] = CreateFieldSetMethod(storage, valueType);
                        }
                        else
                        {
                            prm[5] = CreateFieldGetMethod(storage);
                            prm[6] = CreateFieldSetMethod(storage);
                        }
                    }

                    field = (Field)Activator.CreateInstance(fieldType, prm)!;
                    field.propertyName = property.Name;
                    fieldInfo.SetValue(this, field);
                    field.Caption = CreateDisplayCaption(display, field.AutoTextKey);
                }
                else
                {
                    field.propertyName = property?.Name;

                    if (size != null && size.Value != field.Size)
                        field.Size = size.Value;

                    if (display != null)
                        field.Caption = CreateDisplayCaption(display, field.AutoTextKey);

                    if (addFlags != 0 || removeFlags != 0)
                        field.Flags = (field.Flags & ~removeFlags) | addFlags;

                    if (column != null && string.Compare(column.Name, field.Name, StringComparison.OrdinalIgnoreCase) != 0)
                        throw new InvalidProgramException(string.Format(
                            "Field name '{0}' in type {1} can't be overridden by Column name attribute!",
                                fieldInfo.Name, rowType!.FullName));
                }

                field.comparer = property?.GetAttribute<ComparerAttribute>()?.ToStringComparer()
                    ?? rowComparer
                    ?? dialect.Comparer
                    ?? SqlSettings.DefaultComparer;

                if (scale != null)
                {
                    field.Scale = scale.Value;
                }

                if (defaultValue != null)
                {
                    field.DefaultValue = defaultValue.Value;
                }

                if (selectLevel != null)
                {
                    field.MinSelectLevel = selectLevel.Value;
                }

                if (expression != null)
                {
                    field.Expression = expression.ToString(dialect);
                }

                if (foreignKey != null)
                { 
                    string? foreignKeyTable = foreignKey is UserIdJoinKeyAttribute ? userEntityOptions?.TableName ?? "Users" : foreignKey.Table;
                    string? foreignKeyField = foreignKey is UserIdJoinKeyAttribute ? userEntityOptions?.IdColumnName ?? "UserId" : foreignKey.Field;

                    field.ForeignTable = foreignKeyTable ??
                        expressionSelector.GetBestMatch(((foreignKey is UserIdJoinKeyAttribute ? userEntityOptions?.RowType : null) ?? foreignKey.RowType!)
                            .GetCustomAttributes<TableNameAttribute>(), x => x.Dialect)!.Name;
                    field.ForeignField = foreignKeyField;
                }

                if ((leftJoin != null || innerJoin != null) && string.IsNullOrEmpty(field.ForeignTable))
                    throw new InvalidProgramException(string.Format("Property {0} of row type {1} has a [LeftJoin] or [InnerJoin] attribute " +
                        "but its foreign table is undefined. Make sure it has a valid [ForeignKey] attribute!",
                            fieldInfo.Name, rowType!.FullName));

                if ((leftJoin != null || innerJoin != null) && string.IsNullOrEmpty(field.ForeignField))
                    throw new InvalidProgramException(string.Format("Property {0} of row type {1} has a [LeftJoin] or [InnerJoin] attribute " +
                        "but its foreign field is undefined. Make sure it has a valid [ForeignKey] attribute!",
                            fieldInfo.Name, rowType!.FullName));

                if (leftJoin != null)
                {
                    field.ForeignJoinAlias = new LeftJoin(joins, field.ForeignTable!, leftJoin.Alias,
                        new Criteria(leftJoin.Alias, field.ForeignField!) == field)
                    {
                        RowType = (foreignKey is UserIdJoinKeyAttribute ? userEntityOptions?.RowType : null) ?? foreignKey?.RowType
                    };
                }

                if (innerJoin != null)
                {
                    field.ForeignJoinAlias = new InnerJoin(joins, field.ForeignTable!, innerJoin.Alias,
                        new Criteria(innerJoin.Alias, field.ForeignField!) == field)
                    {
                        RowType = (foreignKey is UserIdJoinKeyAttribute ? userEntityOptions?.RowType : null) ?? foreignKey?.RowType
                    };
                }

                if (textualField != null)
                {
                    field.textualField = textualField.Value;
                }

                if (dateTimeKind != null && field is DateTimeField dtf)
                {
                    dtf.DateTimeKind = dateTimeKind.Value;
                }

                if (CombineReadPermissions(readPermission?.Permission, originReadPermission) is { } effectiveReadPermission)
                {
                    field.readPermission = effectiveReadPermission;
                    field.IsReadPermissionInherited = readPermission == null;
                }

                if (insertPermission != null)
                {
                    field.insertPermission = insertPermission.Permission;
                }

                if (updatePermission != null)
                {
                    field.updatePermission = updatePermission.Permission;
                }

                if (property != null)
                {
                    if (property.PropertyType != null &&
                        field is IEnumTypeField enumTypeField)
                    {
                        if (property.PropertyType.IsEnum)
                        {
                            enumTypeField.EnumType = property.PropertyType;
                        }
                        else
                        {
                            var nullableType = Nullable.GetUnderlyingType(property.PropertyType);
                            if (nullableType != null && nullableType.IsEnum)
                                enumTypeField.EnumType = nullableType;
                        }
                    }

                    var propJoinAttributes = ((IEnumerable<ISqlJoin>)property.GetAttributes<LeftJoinAttribute>())
                        .Concat(property.GetAttributes<InnerJoinAttribute>())
                        .Where(x => x.ToTable != null && x.OnCriteria != null)
                        .GroupBy(x => x.Alias, StringComparer.OrdinalIgnoreCase);

                    foreach (var propJoinGroup in propJoinAttributes)
                    {
                        ISqlJoin? bestMatch;
                        try
                        {
                            bestMatch = expressionSelector.GetBestMatch(propJoinGroup, x => x.Dialect);
                        }
                        catch (AmbiguousMatchException ex)
                        {
                            throw new AmbiguousMatchException(string.Format(
                                "Error while determining join attributes for row type {0}, property '{1}'",
                                    rowType!.FullName, property.Name), ex);
                        }

                        if (bestMatch is LeftJoinAttribute lja)
                        {
                            _ = new LeftJoin(joins, lja.ToTable!, lja.Alias,
                                new Criteria(lja.Alias, lja.OnCriteria!) == field)
                            {
                                RowType = lja.RowType
                            };
                        }
                        else if (bestMatch is InnerJoinAttribute ija)
                        {
                            _ = new InnerJoin(joins, ija.ToTable!, ija.Alias,
                                new Criteria(ija.Alias, ija.OnCriteria!) == field)
                            {
                                RowType = ija.RowType
                            };
                        }
                    }

                    field.propertyName = property.Name;
                    byPropertyName[field.propertyName] = field;

                    if (extraAttrs == null)
                        field.customAttributes = [.. property.GetAttributes<Attribute>()];
                    else
                        field.customAttributes = [.. property.GetAttributes<Attribute>(), .. extraAttrs];
                }

                var idFieldAttribute = field.GetAttribute<IdPropertyAttribute>();
                if (idFieldAttribute != null)
                {
                    if (idField is not null)
                        throw new InvalidProgramException($"{rowType!.FullName} have multiple [IdProperty] attributes!");

                    idField = field;
                }

                var nameFieldAttribute = field.GetAttribute<NamePropertyAttribute>();
                if (nameFieldAttribute != null)
                {
                    if (nameField is not null)
                        throw new InvalidProgramException($"{rowType!.FullName} have multiple [NameProperty] attributes!");

                    nameField = field;
                }
            }

            var rowJoinAttributes = rowCustomAttributes.OfType<ISqlJoin>()
                .GroupBy(x => x.Alias, StringComparer.OrdinalIgnoreCase);

            foreach (var rowJoinGroup in rowJoinAttributes)
            {
                ISqlJoin? bestMatch;
                try
                {
                    bestMatch = expressionSelector.GetBestMatch(rowJoinGroup, x => x.Dialect);
                }
                catch (AmbiguousMatchException ex)
                {
                    throw new AmbiguousMatchException(string.Format(
                        "Error while determining join attributes for row type {0}, join alias '{1}'",
                            rowType!.FullName, rowJoinGroup.Key), ex);
                }

                if (bestMatch is LeftJoinAttribute lja)
                    _ = new LeftJoin(joins, lja.ToTable!, lja.Alias, new Criteria(lja.OnCriteria!))
                    {
                        RowType = lja.RowType
                    };
                else if (bestMatch is InnerJoinAttribute ija)
                    _ = new InnerJoin(joins, ija.ToTable!, ija.Alias, new Criteria(ija.OnCriteria!))
                    {
                        RowType = ija.RowType
                    };
                else if (bestMatch is OuterApplyAttribute oua)
                    _ = new OuterApply(joins, oua.InnerQuery, oua.Alias)
                    {
                        RowType = oua.RowType
                    };
            }

            primaryKeys = [.. this.Where(x => x.flags.HasFlag(FieldFlags.PrimaryKey))];

            if (idField is null)
            {
                var identity = this.Where(x => x.flags.HasFlag(FieldFlags.Identity));
                if (identity.Count() == 1)
                    idField = identity.First();
                else if (primaryKeys.Length == 1)
                    idField = primaryKeys[0];
            }

            foreach (var field in this)
            {
                if (ReferenceEquals(idField, field) ||
                    ReferenceEquals(nameField, field) ||
                    field.GetAttribute<LookupIncludeAttribute>() != null)
                    field.IsLookup = true;
            }

            InferTextualFields();
            AfterInitialize();
            SetFieldsReadPermission();

            isInitialized = true;
        }
    }

    /// <summary>
    /// Gets the fields that have an attribute of the specified type.
    /// </summary>
    /// <typeparam name="TAttr">The type of the attribute.</typeparam>
    /// <returns>The fields that have an attribute of the specified type.</returns>
    public Field[] GetFieldsByAttribute<TAttr>()
        where TAttr : Attribute
    {
        return GetFieldsByAttribute(typeof(TAttr));
    }

    /// <summary>
    /// Gets the fields that have an attribute of the specified type.
    /// </summary>
    /// <param name="attrType">Type of the attribute.</param>
    /// <returns>The fields that have an attribute of the specified type.</returns>
    public Field[] GetFieldsByAttribute(Type attrType)
    {
        var byAttribute = this.byAttribute;

        if (byAttribute != null &&
            byAttribute.TryGetValue(attrType, out Field[]? fieldList))
            return fieldList;

        List<Field> newList = [];

        foreach (var field in this)
        {
            foreach (var attr in field.CustomAttributes)
            {
                if (attrType.IsAssignableFrom(attr.GetType()))
                {
                    newList.Add(field);
                    break;
                }
            }
        }

        fieldList = [.. newList];

        if (byAttribute == null)
        {
            byAttribute = new Dictionary<Type, Field[]>
            {
                { attrType, fieldList }
            };
        }
        else
        {
            byAttribute = new Dictionary<Type, Field[]>(byAttribute)
            {
                [attrType] = fieldList
            };
        }

        this.byAttribute = byAttribute;
        return fieldList;
    }

    private static Delegate CreateFieldGetMethod(FieldInfo fieldInfo)
    {
        Type[] arguments = [typeof(IRow)];
        var getter = new DynamicMethod(string.Concat("_Get", fieldInfo.Name, "_"),
            fieldInfo.FieldType, arguments, fieldInfo.DeclaringType!);

        ILGenerator generator = getter.GetILGenerator();
        generator.Emit(OpCodes.Ldarg_0);
        generator.Emit(OpCodes.Castclass, fieldInfo.DeclaringType!);
        generator.Emit(OpCodes.Ldfld, fieldInfo);
        generator.Emit(OpCodes.Ret);
        return getter.CreateDelegate(typeof(Func<,>).MakeGenericType(typeof(IRow), fieldInfo.FieldType));
    }

    private static Type GetFieldValueType(Type fieldType)
    {
        return fieldValueTypeCache.GetOrAdd(fieldType, FindFieldValueType);
    }

    private static Type FindFieldValueType(Type fieldType)
    {
        foreach (var constructor in fieldType.GetConstructors())
        {
            var parameters = constructor.GetParameters();
            if (parameters.Length != 7 ||
                parameters[0].ParameterType != typeof(ICollection<Field>) ||
                parameters[1].ParameterType != typeof(string) ||
                parameters[2].ParameterType != typeof(LocalText) ||
                parameters[3].ParameterType != typeof(int) ||
                parameters[4].ParameterType != typeof(FieldFlags))
                continue;

            var getterType = parameters[5].ParameterType;
            var setterType = parameters[6].ParameterType;
            if (!getterType.IsGenericType ||
                getterType.GetGenericTypeDefinition() != typeof(Func<,>) ||
                !setterType.IsGenericType ||
                setterType.GetGenericTypeDefinition() != typeof(Action<,>))
                continue;

            var getterArguments = getterType.GetGenericArguments();
            var setterArguments = setterType.GetGenericArguments();
            if (getterArguments[0] == typeof(IRow) &&
                setterArguments[0] == typeof(IRow) &&
                getterArguments[1] == setterArguments[1])
                return getterArguments[1];
        }

        throw new InvalidProgramException($"Field type {fieldType.FullName} must have a constructor with Func<IRow, TValue> and Action<IRow, TValue> parameters.");
    }

    private static Delegate CreateFieldGetMethod(FieldInfo fieldInfo, Type valueType)
    {
        Type[] arguments = [typeof(IRow)];
        var getter = new DynamicMethod(string.Concat("_Get", fieldInfo.Name, "_"),
            valueType, arguments, fieldInfo.DeclaringType!);

        ILGenerator generator = getter.GetILGenerator();
        generator.Emit(OpCodes.Ldarg_0);
        generator.Emit(OpCodes.Castclass, fieldInfo.DeclaringType!);
        generator.Emit(OpCodes.Ldfld, fieldInfo);
        generator.Emit(valueType.IsValueType ? OpCodes.Unbox_Any : OpCodes.Castclass, valueType);
        generator.Emit(OpCodes.Ret);
        return getter.CreateDelegate(typeof(Func<,>).MakeGenericType(typeof(IRow), valueType));
    }

    private static Delegate CreateFieldSetMethod(FieldInfo fieldInfo)
    {
        Type[] arguments = [typeof(IRow), fieldInfo.FieldType];
        var getter = new DynamicMethod(string.Concat("_Set", fieldInfo.Name, "_"),
            null, arguments, fieldInfo.DeclaringType!);

        ILGenerator generator = getter.GetILGenerator();
        generator.Emit(OpCodes.Ldarg_0);
        generator.Emit(OpCodes.Castclass, fieldInfo.DeclaringType!);
        generator.Emit(OpCodes.Ldarg_1);
        generator.Emit(OpCodes.Stfld, fieldInfo);
        generator.Emit(OpCodes.Ret);
        return getter.CreateDelegate(typeof(Action<,>).MakeGenericType(typeof(IRow), fieldInfo.FieldType));
    }

    private static Delegate CreateFieldSetMethod(FieldInfo fieldInfo, Type valueType)
    {
        Type[] arguments = [typeof(IRow), valueType];
        var setter = new DynamicMethod(string.Concat("_Set", fieldInfo.Name, "_"),
            null, arguments, fieldInfo.DeclaringType!);

        ILGenerator generator = setter.GetILGenerator();
        generator.Emit(OpCodes.Ldarg_0);
        generator.Emit(OpCodes.Castclass, fieldInfo.DeclaringType!);
        generator.Emit(OpCodes.Ldarg_1);
        if (valueType.IsValueType)
            generator.Emit(OpCodes.Box, valueType);
        generator.Emit(OpCodes.Stfld, fieldInfo);
        generator.Emit(OpCodes.Ret);
        return setter.CreateDelegate(typeof(Action<,>).MakeGenericType(typeof(IRow), valueType));
    }

    private void InferTextualFields()
    {
        foreach (var field in this)
        {
            if (!string.IsNullOrEmpty(field.ForeignTable) &&
                field.TextualField == null)
            {
                foreach (var join in joins.Values)
                {
                    if (string.Compare(field.ForeignTable, join.Table, StringComparison.OrdinalIgnoreCase) == 0 &&
                        (join is LeftJoin || join is InnerJoin) &&
                        join.OnCriteria is object &&
                        join.OnCriteria.ToStringIgnoreParams().Contains(field.Expression, StringComparison.OrdinalIgnoreCase))
                    {
                        foreach (var f in this)
                            if (string.Compare(f.JoinAlias, join.Name, StringComparison.OrdinalIgnoreCase) == 0 &&
                                f is StringField)
                            {
                                field.TextualField = f.Name;
                                break;
                            }
                    }

                    if (field.TextualField != null)
                        break;
                }
            }
        }
    }

    /// <summary>
    /// Creates an exception indicating that the row fields has not been initialized.
    /// </summary>
    /// <param name="property">The property being accessed.</param>
    /// <returns>The initialization error.</returns>
    private InvalidOperationException PropertyReadError([CallerMemberName] string? property = default)
    {
        return new InvalidOperationException($"Error reading '{property}' of {GetType().Name}. It has not been initialized.");
    }

    /// <summary>
    /// Gets the name of the table.
    /// </summary>
    /// <value>
    /// The name of the table.
    /// </value>
    public string TableName => tableName ?? throw PropertyReadError();

    /// <summary>
    /// Gets the database.
    /// </summary>
    /// <value>
    /// The database.
    /// </value>
    public string? Database => database;

    /// <summary>
    /// Gets the schema.
    /// </summary>
    /// <value>
    /// The schema.
    /// </value>
    public string? Schema => schema;

    /// <summary>
    /// Gets the table only.
    /// </summary>
    /// <value>
    /// The table only.
    /// </value>
    public string TableOnly => tableOnly ?? throw PropertyReadError();

    /// <summary>
    /// Gets or sets the field prefix.
    /// </summary>
    /// <value>
    /// The field prefix.
    /// </value>
    public string FieldPrefix
    {
        get { return fieldPrefix ?? ""; }
        set { fieldPrefix = value; }
    }

    /// <summary>
    /// Gets or sets the local text prefix.
    /// </summary>
    /// <value>
    /// The local text prefix.
    /// </value>
    public string LocalTextPrefix
    {
        get { return localTextPrefix ?? RowIdentifier; }
        set { localTextPrefix = value; }
    }

    /// <summary>
    /// Gets the module identifier.
    /// </summary>
    /// <value>
    /// The module identifier.
    /// </value>
    public string ModuleIdentifier => moduleIdentifier ?? throw PropertyReadError();

    /// <summary>
    /// Gets the row identifier.
    /// </summary>
    /// <value>
    /// The row identifier.
    /// </value>
    public string RowIdentifier
    {
        get
        {
            var name = rowType!.Name;
            if (name.EndsWith("Row", StringComparison.Ordinal))
                name = name[0..^3];

            return string.IsNullOrEmpty(moduleIdentifier) ? name : moduleIdentifier + "." + name;
        }
    }

    /// <summary>
    /// Gets the connection key.
    /// </summary>
    /// <value>
    /// The connection key.
    /// </value>
    public string ConnectionKey => connectionKey ?? throw PropertyReadError();


    /// <summary>
    /// Gets the dialect.
    /// </summary>
    /// <value>
    /// The dialect.
    /// </value>
    public ISqlDialect Dialect => dialect ?? throw PropertyReadError();

    /// <summary>
    /// Gets or sets the generation key.
    /// </summary>
    /// <value>
    /// The generation key.
    /// </value>
    public string GenerationKey
    {
        get
        {
            if (generationKey != null)
                return generationKey;

            generationKey = connectionKey + "." + TableName;
            return generationKey;
        }
        set
        {
            generationKey = value;
        }
    }

    /// <summary>
    /// Gets the identifier field.
    /// </summary>
    /// <value>
    /// The identifier field.
    /// </value>
    public Field? IdField => idField;
    /// <summary>
    /// Gets the name field.
    /// </summary>
    /// <value>
    /// The name field.
    /// </value>
    public Field? NameField => nameField;
    /// <summary>
    /// Gets the primary keys.
    /// </summary>
    /// <value>
    /// The primary keys.
    /// </value>
    public Field[]? PrimaryKeys => primaryKeys;

    /// <summary>
    /// Gets the sort orders.
    /// </summary>
    /// <value>
    /// The sort orders.
    /// </value>
    public Tuple<Field, bool>[] SortOrders
    {
        get
        {
            if (sortOrders == null)
            {
                var list = new List<Tuple<Field, int>>();
                foreach (var @field in this)
                {
                    var sortAttr = @field.CustomAttributes
                        .OfType<SortOrderAttribute>().FirstOrDefault();

                    if (sortAttr != null)
                        list.Add(new Tuple<Field, int>(@field, sortAttr.SortOrder));
                }

                sortOrders = [.. list.OrderBy(x => Math.Abs(x.Item2)).Select(x => 
                    new Tuple<Field, bool>(x.Item1, x.Item2 < 0))];
            }

            return sortOrders;
        }
    }

    /// <summary>
    /// Inserts an element into the <see cref="T:System.Collections.ObjectModel.Collection`1" /> at the specified index.
    /// </summary>
    /// <param name="index">The zero-based index at which <paramref name="item" /> should be inserted.</param>
    /// <param name="item">The object to insert. The value can be <see langword="null" /> for reference types.</param>
    /// <exception cref="InvalidOperationException">field collection can't be modified!</exception>
    /// <exception cref="ArgumentNullException">item</exception>
    /// <exception cref="ArgumentOutOfRangeException">item</exception>
    protected override void InsertItem(int index, Field item)
    {
        if (isInitialized)
            throw new InvalidOperationException("field collection can't be modified!");

        ArgumentNullException.ThrowIfNull(item);

        if (byName.ContainsKey(item.Name))
            throw new ArgumentOutOfRangeException(nameof(item),
                string.Format("field list already contains a field with name '{0}'", item.Name));

        item.Fields?.Remove(item);

        base.InsertItem(index, item);

        item.fields = this;
        item.Index = index;

        byName[item.Name] = item;
    }

    /// <summary>
    /// Removes the element at the specified index of the <see cref="T:System.Collections.ObjectModel.Collection`1" />.
    /// </summary>
    /// <param name="index">The zero-based index of the element to remove.</param>
    /// <exception cref="InvalidOperationException">field collection can't be modified!</exception>
    protected override void RemoveItem(int index)
    {
        if (isInitialized)
            throw new InvalidOperationException("field collection can't be modified!");

        var item = base[index];
        base.RemoveItem(index);
        item.Index = -1;
        item.fields = null;
        byName.Remove(item.Name);
        for (int i = index; i < Count; i++)
            this[i].index = i;
    }

    /// <summary>
    /// Replaces the element at the specified index.
    /// </summary>
    /// <param name="index">The zero-based index of the element to replace.</param>
    /// <param name="item">The new value for the element at the specified index. The value can be <see langword="null" /> for reference types.</param>
    /// <exception cref="InvalidOperationException">field collection can't be modified!</exception>
    /// <exception cref="ArgumentNullException">item</exception>
    /// <exception cref="ArgumentOutOfRangeException">item</exception>
    protected override void SetItem(int index, Field item)
    {
        if (isInitialized)
            throw new InvalidOperationException("field collection can't be modified!");

        ArgumentNullException.ThrowIfNull(item);

        if (byName.ContainsKey(item.Name))
            throw new ArgumentOutOfRangeException(nameof(item),
                string.Format("field list already contains a field with name '{0}'", item.Name));

        var old = base[index];

        base.SetItem(index, item);

        old.Index = -1;
        old.fields = null;
        byName.Remove(old.Name);

        item.Index = index;
        item.fields = this;
        byName[item.Name] = item;
    }

    private void SetFieldsReadPermission()
    {
        var readPerm = rowType!.GetCustomAttribute<FieldReadPermissionAttribute>();
        if (readPerm == null || readPerm.ApplyToLookups)
            return;

        var permission = readPerm.Permission;
        foreach (var field in this)
        {
            if ((field.ReadPermission == null || field.IsReadPermissionInherited) &&
                !ReferenceEquals(idField, field) &&
                !ReferenceEquals(nameField, field) &&
                field.GetAttribute<LookupIncludeAttribute>() == null)
            {
                field.ReadPermission = CombineReadPermissions(permission, field.ReadPermission);
                field.InsertPermission ??= permission;
                field.UpdatePermission ??= permission;
            }
        }
    }

    /// <summary>
    /// Gets the read permission of a field for two ones that it needs, e.g. a joined field of a row with a permission for its
    /// fields needs that one and the one of its source.
    /// </summary>
    internal static string? CombineReadPermissions(string? permission, string? other)
    {
        if (string.IsNullOrEmpty(other) || other == permission || (other == SpecialPermissionKeys.Public && !string.IsNullOrEmpty(permission)))
            return permission;

        if (string.IsNullOrEmpty(permission) || permission == SpecialPermissionKeys.Public)
            return other;

        return PermissionExpressionParser.ToOperand(permission!) + "&" + PermissionExpressionParser.ToOperand(other!);
    }

    private volatile bool calledRowCreated;

    internal void RowCreated(IRow row)
    {
        if (calledRowCreated)
            return;

        // rows sharing the same fields instance can be constructed concurrently, so this
        // must only apply the row level permissions once
        lock (initializeLock)
        {
            if (calledRowCreated)
                return;

#pragma warning disable CA2208 // Instantiate argument exceptions correctly
            if (row is IIdRow && idField is null)
                throw new ArgumentOutOfRangeException(nameof(IdField),
                    $"Row type {GetType().FullName} has IIdRow interface but does not have a field with [IdProperty] attribute!");

            if (row is INameRow && nameField is null)
                throw new ArgumentOutOfRangeException(nameof(IdField),
                    $"Row type {GetType().FullName} has INameRow interface but does not have a field with [NameProperty] attribute!");
#pragma warning restore CA2208 // Instantiate argument exceptions correctly

            calledRowCreated = true;
        }
    }


    /// <summary>
    /// Finds a field by its column or field name.
    /// </summary>
    /// <param name="fieldName">The column or field name.</param>
    /// <returns>The matching field, or <see langword="null"/> if no field has that name.</returns>
    /// <remarks>
    /// This lookup does not search by C# property name. Use <see cref="FindFieldByPropertyName"/> for a
    /// property-name lookup, or <see cref="FindFieldByPropertyOrFieldName"/> when the name may be a property
    /// name or any column or field name.
    /// </remarks>
    public Field? FindField(string? fieldName)
    {
        if (fieldName != null && byName.TryGetValue(fieldName, out Field? field))
            return field;
        else
            return null;
    }

    /// <summary>
    /// Finds a field by its C# property name.
    /// </summary>
    /// <param name="propertyName">The C# property name.</param>
    /// <returns>The matching field, or <see langword="null"/> if no field has that property.</returns>
    /// <remarks>
    /// This lookup does not fall back to a column or field name. Use <see cref="FindField"/> to search by
    /// column or field name, or <see cref="FindFieldByPropertyOrFieldName"/> to try the property name first
    /// and then fall back to any column or field name. Use <see cref="FindFieldByPublicName"/> if that fallback
    /// should only match fields without a corresponding property.
    /// </remarks>
    public Field? FindFieldByPropertyName(string? propertyName)
    {
        if (propertyName != null && byPropertyName.TryGetValue(propertyName, out Field? field))
            return field;
        else
            return null;
    }

    /// <summary>
    /// Finds a field by its public name: its C# property name, or its field name when it has no corresponding property.
    /// </summary>
    /// <param name="name">A C# property name, or the field name of a field without a corresponding property.</param>
    /// <returns>The matching field, or <see langword="null"/> if no eligible field matches.</returns>
    /// <remarks>
    /// Property-name matches take precedence. A column or field name is accepted only if the matching field has no
    /// corresponding C# property name, so a property-backed field cannot be resolved by its column name. Use
    /// <see cref="FindFieldByPropertyOrFieldName"/> to also allow column or field names for property-backed fields.
    /// </remarks>
    public Field? FindFieldByPublicName(string? name)
    {
        if (name == null)
            return null;

        if (byPropertyName.TryGetValue(name, out Field? prop))
            return prop;

        if (byName.TryGetValue(name, out Field? noprop) &&
            string.IsNullOrEmpty(noprop.PropertyName))
            return noprop;

        return null;
    }    

    /// <summary>
    /// Finds a field by its C# property name, falling back to its column or field name.
    /// </summary>
    /// <param name="name">The C# property name or the column or field name.</param>
    /// <returns>The matching field, or <see langword="null"/> if no field matches.</returns>
    /// <remarks>
    /// A property-name match takes precedence. If no property matches, this lookup accepts a column or field name
    /// even when the matching field has a corresponding C# property. Use <see cref="FindFieldByPublicName"/> to
    /// restrict that fallback to fields without a corresponding property.
    /// </remarks>
    public Field? FindFieldByPropertyOrFieldName(string? name)
    {
        return FindFieldByPropertyName(name) ?? FindField(name);
    }

    /// <summary>
    /// Finds a field by a name that comes from a request. It is the same as <see cref="FindFieldByPublicName"/>, or as
    /// <see cref="FindFieldByPropertyOrFieldName"/> if <see cref="EntitySettings.AllowFieldNamesInRequests"/> is on.
    /// </summary>
    /// <param name="name">The name in the request.</param>
    /// <returns>The matching field, or <see langword="null"/> if no eligible field matches.</returns>
    public Field? FindFieldByRequestName(string? name)
    {
        return EntitySettings.AllowFieldNamesInRequests ?
            FindFieldByPropertyOrFieldName(name) : FindFieldByPublicName(name);
    }

    /// <summary>
    /// Locks the alias.
    /// </summary>
    public void LockAlias()
    {
        aliasLocked = true;
    }

    /// <summary>
    /// Replaces the alias with.
    /// </summary>
    /// <param name="newAlias">The new alias.</param>
    /// <exception cref="ArgumentNullException">newAlias</exception>
    /// <exception cref="InvalidOperationException">Please use As() method to alias this fields object!</exception>
    public void ReplaceAliasWith(string newAlias)
    {
        if (string.IsNullOrEmpty(newAlias))
            throw new ArgumentNullException(nameof(newAlias));

        if (aliasLocked)
            throw new InvalidOperationException(
                "Please use As() method to alias this fields object!");

        if (newAlias == alias)
        {
            aliasLocked = true;
            return;
        }

        var aliasPrefix = newAlias + "_";

        var joinByKey = new HashSet<string>(joins.Keys, StringComparer.OrdinalIgnoreCase);

        string mapAlias(string x)
        {
            if (x == "t0" || x == "T0")
                return newAlias;

            if (!joinByKey.Contains(x))
                return x;

            return aliasPrefix + x;
        }

        [return:NotNullIfNotNull(nameof(x))]
        string? mapExpression(string? x)
        {
            if (x == null)
                return null;

            return JoinAliasLocator.ReplaceAliases(x, mapAlias);
        }

        aliasLocked = true;

        foreach (var field in this)
        {
            field.expression = mapExpression(field.expression);
            field.criteria = null;

            if (field.referencedAliases != null && field.ReferencedAliases!.Count > 0)
            {
                var old = field.ReferencedAliases.ToArray();
                field.ReferencedAliases.Clear();
                foreach (var x in old)
                    field.ReferencedAliases.Add(mapAlias(x));
            }

            field.join = null;
            field.joinAlias = field.joinAlias == null ? null : mapAlias(field.joinAlias);
        }

        var oldJoins = joins.ToArray();
        joins.Clear();
        foreach (var join in oldJoins)
        {
            // Metadata join ON criteria is effectively always a BaseCriteria and is expected to be
            // param-free (ToString throws for param-bearing criteria), so rebuilding it textually
            // is safe here. A bare ICriteria is not a walkable tree, hence only its ToString maps.
            BaseCriteria? onCriteria;
            if (join.Value.OnCriteria is BinaryCriteria bc)
                onCriteria = new BinaryCriteria(
                    new Criteria(mapExpression(bc.LeftOperand.ToString())),
                    bc.Operator,
                    new Criteria(mapExpression(bc.RightOperand.ToString())));
            else
            {
                if (join.Value.OnCriteria is null)
                    onCriteria = null;
                else
                    onCriteria = new Criteria(mapExpression(join.Value.OnCriteria!.ToString())!);
            }

            _ = new ReplacedJoin(joins,
                mapExpression(join.Value.Table)!,
                mapAlias(join.Value.Name),
                onCriteria,
                join.Value.GetKeyword())
            {
                RowType = join.Value.RowType
            };
        }

        foreach (var field in this)
        {
            if (field.ForeignJoinAlias is Join foreignJoin &&
                joins.TryGetValue(mapAlias(foreignJoin.Name), out Join? replacedJoin))
                field.ForeignJoinAlias = replacedJoin;
        }

        alias = newAlias;
        aliasDot = newAlias + ".";
    }

    private class ReplacedJoin(IDictionary<string, Join> joins,
        string toTable, string alias, ICriteria? onCriteria, string keyword) : Join(joins, toTable, alias, onCriteria)
    {
        private readonly string keyword = keyword;

        public override string GetKeyword()
        {
            return keyword;
        }
    }

    /// <summary>
    /// List of all joins in entity
    /// </summary>
    public IDictionary<string, Join> Joins => joins;

    string IAlias.Name => alias;

    string IAlias.NameDot => aliasDot;

    string? IAlias.Table => tableName;

    /// <summary>
    /// Gets the name of the alias.
    /// </summary>
    /// <value>
    /// The name of the alias.
    /// </value>
    public string AliasName => alias;
}