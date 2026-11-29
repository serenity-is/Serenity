using System.Collections;

namespace Serenity.Web;

/// <summary>
/// Generic lookup script type for rows. For a row with a <see cref="SharedLocalizationAttribute"/> or a
/// <see cref="LocalizationRowAttribute"/> whose <c>LocalizeListByDefault</c> is true, the localizable fields it selects are
/// translated to the language of the user, like the list, so a lookup is generated and cached for each language.
/// </summary>
/// <typeparam name="TRow">The row type.</typeparam>
public class RowLookupScript<TRow> : LookupScript, ICacheSuffix
    where TRow: class, IRow, new()
{
    /// <summary>
    /// The SQL connections.
    /// </summary>
    protected readonly ISqlConnections sqlConnections;

    // like the list, as client code may look an item up by its text
    private readonly SharedLocalizationInfo? sharedLocalization = SharedLocalizationInfo.For(typeof(TRow)) is { } info &&
        info.Attribute.LocalizeListByDefault ? info : null;
    private readonly bool localizationRow = typeof(TRow).GetCustomAttribute<LocalizationRowAttribute>()?.LocalizeListByDefault == true;

    /// <summary>
    /// Gets the suffix of the cache key of the lookup: the language of the user when its items are translated, for a row
    /// with a <see cref="SharedLocalizationAttribute"/> or a <see cref="LocalizationRowAttribute"/> whose
    /// <c>LocalizeListByDefault</c> is true, else an empty string.
    /// </summary>
    public virtual string CacheSuffix => sharedLocalization is null && !localizationRow ? "" : CultureInfo.CurrentUICulture.Name;

    /// <summary>
    /// Applies the sort order to the query.
    /// </summary>
    /// <param name="query">The query.</param>
    protected virtual void ApplyOrder(SqlQuery query)
    {
        var ext = (ISqlQueryExtensible)query;
        var row = (IRow)ext.FirstIntoRow!;

        if (row.NameField is not null)
            query.OrderBy(row.NameField);
        else if (row.IdField is not null)
            query.OrderBy(row.IdField);
    }

    /// <summary>
    /// Prepares the SQL query to select fields.
    /// </summary>
    /// <param name="query">The SQL query.</param>
    protected virtual void PrepareQuery(SqlQuery query)
    {
        var ext = (ISqlQueryExtensible)query;
        var row = (IRow)ext.FirstIntoRow!;

        if (row.IdField is not null)
            query.Select(row.IdField);

        if (row.NameField is not null)
            query.Select(row.NameField);

        var list = new List<object>();

        foreach (var f in row.GetFields().Where(x => 
            x.CustomAttributes.OfType<LookupIncludeAttribute>().Any()))
        {
            query.Select(f);
        }
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="RowLookupScript{TRow}"/> class.
    /// </summary>
    /// <param name="sqlConnections">The SQL connections.</param>
    /// <exception cref="ArgumentNullException"><paramref name="sqlConnections"/> is <c>null</c>.</exception>
    public RowLookupScript(ISqlConnections sqlConnections)
        : base()
    {
        this.sqlConnections = sqlConnections ?? throw new ArgumentNullException(nameof(sqlConnections));

        var row = new TRow();

        if (row.IdField is Field idField)
        {
            IdField = idField.PublicName;
        }

        if (row.NameField is Field nameField)
        {
            TextField = nameField.PublicName;
        }

        if (row is IParentIdRow treeRow)
        {
            ParentIdField = treeRow.ParentIdField.PublicName;
        }

        var readPermission = typeof(TRow).GetCustomAttribute<ReadPermissionAttribute>(true);
        if (readPermission != null)
            Permission = readPermission.Permission;

        GroupKey = row.GetFields().GenerationKey;
    }

    /// <inheritdoc/>
    protected override IEnumerable GetItems()
    {
        var list = new List<TRow>();
        var loader = new TRow();

        var query = new SqlQuery()
            .From(loader);

        PrepareQuery(query);
        ApplyOrder(query);

        using (var connection = sqlConnections.NewByKey(loader.Fields.ConnectionKey))
        {
            query.ForEach(connection, delegate ()
            {
                list.Add(loader.Clone());
            });

            // only the fields of the lookup, so that the items don't get the ones it leaves out
            var ext = (ISqlQueryExtensible)query;
            if (sharedLocalization is not null)
            {
                var fields = sharedLocalization.Fields.Where(x => ext.GetSelectIntoIndex(x) >= 0).ToArray();
                if (fields.Length > 0)
                    DataTranslationStore.ApplyTranslations(connection, list, DataTranslationLanguages.Current(null), fields);
            }
            else if (localizationRow)
            {
                var fields = loader.GetFields().Where(x => ext.GetSelectIntoIndex(x) >= 0).ToArray();
                LocalizationRowTranslations.Apply(connection, list, DataTranslationLanguages.Current(null), fields);
            }
        }

        return list;
    }
}