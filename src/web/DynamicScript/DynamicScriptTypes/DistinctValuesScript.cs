using System.Collections;

namespace Serenity.Web;

/// <summary>
/// A dynamic script type for distinct values of a field.
/// </summary>
/// <typeparam name="TRow">The row type.</typeparam>
public class DistinctValuesScript<TRow> : LookupScript
   where TRow : class, IRow, new()
{
    private readonly ISqlConnections connections;
    private readonly string propertyName;
    private readonly string? rowPermission;
    private readonly string? defaultPermission;

    /// <summary>
    /// Initializes a new instance of the <see cref="DistinctValuesScript{TRow}"/> class.
    /// </summary>
    /// <param name="connections">The SQL connections.</param>
    /// <param name="propertyName">The property name.</param>
    /// <exception cref="ArgumentNullException"><paramref name="connections"/> or <paramref name="propertyName"/> is <c>null</c>.</exception>
    public DistinctValuesScript(ISqlConnections connections, string propertyName)
    {
        this.connections = connections ?? throw new ArgumentNullException(nameof(connections));
        this.propertyName = propertyName ?? throw new ArgumentNullException(nameof(propertyName));

        var row = new TRow();
        var field = GetFieldFrom(row);

        var isProtected = field.MinSelectLevel == SelectLevel.Never ||
            (EntityFieldExtensions.IsSensitiveFieldBasedOnInterfaces(field, row) &&
             field.GetAttribute<MinSelectLevelAttribute>() == null);

        rowPermission = typeof(TRow).GetCustomAttribute<ReadPermissionAttribute>(true)?.Permission;

        // a permission set for the editor, or by the code that registers the script, is used instead of this
        Permission = defaultPermission = isProtected ? SpecialPermissionKeys.Deny :
            field.ReadPermission.TrimToNull() ?? rowPermission;

        GroupKey = row.GetFields().GenerationKey;

        TextField = "v";
        IdField = "v";
    }

    /// <inheritdoc/>
    /// <remarks>The permission of the row is also needed, unless another <see cref="DynamicScript.Permission"/> is assigned
    /// to the script.</remarks>
    public override bool HasPermission(IPermissionService permissions)
    {
        return base.HasPermission(permissions) &&
            (rowPermission is null || Permission != defaultPermission || permissions.HasPermission(rowPermission));
    }

    private Field GetFieldFrom(IRow row)
    {
        Field field = row.FindFieldByPropertyOrFieldName(propertyName) ?? 
            throw new InvalidProgramException(string.Format(CultureInfo.CurrentCulture,
                "Property '{0}' specified in a distinct values script on " +
                "row type {1} is not found!", propertyName, row.GetType().FullName));
        return field;
    }

    /// <summary>
    /// Applies the sort order to the query.
    /// </summary>
    /// <param name="query">The query.</param>
    protected virtual void ApplyOrder(SqlQuery query)
    {
        var ext = (ISqlQueryExtensible)query;
        var row = (IRow)ext.FirstIntoRow!;
        query.OrderBy(GetFieldFrom(row));
    }

    /// <summary>
    /// Prepares the SQL query.
    /// </summary>
    /// <param name="query">The SQL query.</param>
    protected virtual void PrepareQuery(SqlQuery query)
    {
        var ext = (ISqlQueryExtensible)query;
        var row = (IRow)ext.FirstIntoRow!;
        var field = GetFieldFrom(row);

        query.Select(field)
            .Distinct(true)
            .Where(field.IsNotNull());

        if (field is StringField)
            query.Where(field != "");
    }

    /// <inheritdoc/>
    public override string GetScript()
    {
        return string.Format(DataScript.SetScriptDataFormat, 
            ("Lookup." + LookupKey).ToSingleQuoted(),
            string.Format(NewLookupFormat,
                JSON.Stringify(LookupParams, writeNulls: false),
                JSON.Stringify(GetItems(), writeNulls: false) +
                ".map(function(x) { return { v: x }; })"));
    }

    /// <inheritdoc/>
    protected override IEnumerable GetItems()
    {
        var loader = new TRow();
        var field = GetFieldFrom(loader);
        var list = new List<object?>();

        var query = new SqlQuery()
            .From(loader);

        PrepareQuery(query);
        ApplyOrder(query);

        if (!IncludeDeleted && ServiceQueryHelper.GetNotDeletedCriteria(loader) is { } notDeleted)
            query.Where(notDeleted);

        using (var connection = connections.NewByKey(loader.Fields.ConnectionKey))
        {
            query.ForEach(connection, delegate ()
            {
                list.Add(field.AsObject(loader));
            });
        }

        return list;
    }
}