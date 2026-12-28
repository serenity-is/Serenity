namespace Serenity.Data;

/// <summary>
///   Extensions for objects implementing the <see cref="IFilterableQuery"/> interface.
/// </summary>
public static class EntityQueryExtensions
{
    /// <summary>
    /// Gets the fields with the alias that the row has in the FROM or the joins of the query, e.g. for <c>From(row, "P")</c>.
    /// </summary>
    internal static RowFieldsBase GetSourceFields(SqlQuery query, RowFieldsBase fields)
    {
        RowFieldsBase? source = null;
        var isAliasOfOther = false;
        foreach (var other in ((ISqlQueryExtensible)query).FromSources.OfType<RowFieldsBase>())
        {
            if (other.GetType() != fields.GetType())
            {
                isAliasOfOther |= string.Equals(other.AliasName, fields.AliasName, StringComparison.OrdinalIgnoreCase);
                continue;
            }

            if (string.Equals(other.AliasName, fields.AliasName, StringComparison.OrdinalIgnoreCase))
                return fields;

            source ??= other;
        }

        // the alias of the row is the one of another table, so it can only be a joined one
        if (source is null && isAliasOfOther)
            source = ((ISqlQueryExtensible)query).JoinSources.OfType<RowFieldsBase>()
                .FirstOrDefault(x => x.GetType() == fields.GetType());

        return source ?? fields;
    }

    /// <summary>
    ///   Adds all field values in a row to the where clause with equality operator and auto named parameters 
    ///   (field name prefixed with '@'). An assigned field with a null value matches no record, use the overload with
    ///   emitIsNull to find the records without a value.
    /// </summary>
    /// <param name="self">
    ///   The query to add the where clause to.
    /// </param>
    /// <param name="row">
    ///   The row with modified field values to be added to the where clause (key row). Must be in TrackAssignments mode, 
    ///   or an exception is raised.
    /// </param>
    /// <returns>
    ///   The object itself.
    /// </returns>
    public static T WhereEqual<T>(this T self, IRow row) where T : IFilterableQuery
    {
        return WhereEqual(self, row, emitIsNull: false);
    }

    /// <summary>
    ///   Adds all field values in a row to the where clause with equality operator and auto named parameters 
    ///   (field name prefixed with '@').
    /// </summary>
    /// <param name="self">
    ///   The query to add the where clause to.
    /// </param>
    /// <param name="row">
    ///   The row with modified field values to be added to the where clause (key row). Must be in TrackAssignments mode, 
    ///   or an exception is raised.
    /// </param>
    /// <param name="emitIsNull">
    ///   When true, an IS NULL filter is emitted for the assigned fields with a null value. When false, they produce a
    ///   plain equality against NULL that never matches.
    /// </param>
    /// <returns>
    ///   The object itself.
    /// </returns>
    public static T WhereEqual<T>(this T self, IRow row, bool emitIsNull) where T : IFilterableQuery
    {
        ArgumentNullException.ThrowIfNull(row);
        if (!row.TrackAssignments)
            throw new ArgumentException("row must be in TrackAssignments mode to determine modified fields.");
        foreach (var field in row.Fields)
        {
            if (!row.IsAssigned(field))
                continue;

            if (emitIsNull && field.IsNull(row))
                self.Where(new Criteria(field).IsNull());
            else
                self.Where(field == self.AddParam(field.AsSqlValue(row)));
        }

        return self;
    }

    /// <summary>
    ///   Sets all field values in a row with auto named parameters (field name prefixed with '@').
    /// </summary>
    /// <param name="self">
    ///   The query to set the field values on.
    /// </param>
    /// <param name="row">
    ///   The row with modified field values. Must be in TrackAssignments mode, or an exception is raised.
    /// </param>
    /// <param name="exclude">
    ///   The field to exclude from being set.
    /// </param>
    /// <returns>
    ///   The object itself.
    /// </returns>
    public static T Set<T>(this T self, IRow row, IField? exclude = null) where T : ISetFieldByStatement
    {
        ArgumentNullException.ThrowIfNull(row);

        if (!row.TrackAssignments)
            throw new ArgumentException("row must be in TrackAssignments mode to determine modified fields.");

        foreach (var field in row.Fields)
            if (!ReferenceEquals(field, exclude) && row.IsAssigned(field))
                self.Set(field, field.AsSqlValue(row));

        return self;
    }

    /// <summary>
    ///   Adds actual table fields in a row to the select list of a query.
    /// </summary>
    /// <param name="query">
    ///   Query to select fields into (required).
    /// </param>
    /// <param name="row">
    ///   Row with fields to be selected (required).
    /// </param>
    /// <param name="exclude">
    ///   Fields to be excluded (optional).
    /// </param>
    public static SqlQuery SelectTableFields(this SqlQuery query, IRow row, params Field[] exclude)
    {
        ArgumentNullException.ThrowIfNull(query);

        ArgumentNullException.ThrowIfNull(row);

        HashSet<Field>? excludeFields =
            (exclude != null && exclude.Length > 0) ? [.. exclude] : null;

        var fields = row.Fields;
        var source = GetSourceFields(query, row.Fields);

        for (int i = 0; i < fields.Count; i++)
        {
            Field field = fields[i];
            if (EntityFieldExtensions.IsTableField(field) || field.IsOtherColumn)
            {
                if (excludeFields == null ||
                    !excludeFields.Contains(field))
                    query.Select(source[i]);
            }
        }

        return query;
    }

    /// <summary>
    ///   Adds foreign / calculated table fields in a row to the select list of a query.
    /// </summary>
    /// <param name="query">
    ///   Query to select fields into (required).
    /// </param>
    /// <param name="row">
    ///   Row with fields to be selected (required).
    /// </param>
    /// <param name="exclude">
    ///   Fields to be excluded (optional).
    /// </param>
    public static SqlQuery SelectForeignFields(this SqlQuery query, IRow row, params Field[] exclude)
    {
        ArgumentNullException.ThrowIfNull(query);

        ArgumentNullException.ThrowIfNull(row);

        HashSet<Field>? excludeFields =
            (exclude != null && exclude.Length > 0) ? [.. exclude] : null;

        var fields = row.Fields;
        var source = GetSourceFields(query, row.Fields);

        for (int i = 0; i < fields.Count; i++)
        {
            Field field = fields[i];
            if (!EntityFieldExtensions.IsTableField(field) && !field.IsOtherColumn &&
                (field.Flags & FieldFlags.NotMapped) != FieldFlags.NotMapped)
            {
                if (excludeFields == null ||
                    !excludeFields.Contains(field))
                    query.Select(source[i]);
            }
        }

        return query;
    }

    /// <summary>
    ///   Adds foreign / calculated table fields in a row to the select list of a query.
    /// </summary>
    /// <param name="query">
    ///   Query to select fields into (required).
    /// </param>
    public static SqlQuery SelectNonTableFields(this SqlQuery query)
    {
        ArgumentNullException.ThrowIfNull(query);

        var ext = (ISqlQueryExtensible)query;
        var row = ext.FirstIntoRow as IRow ?? throw new InvalidOperationException(
            "The query has no INTO row. Use the Into() method to specify a row before selecting its fields.");

        return SelectForeignFields(query, row);
    }

    /// <summary>
    ///   Adds actual table fields in a row to the select list of a query.
    /// </summary>
    /// <param name="query">
    ///   Query to select fields into (required).
    /// </param>
    /// <param name="exclude">
    ///   Fields to be excluded (optional).
    /// </param>
    public static SqlQuery SelectTableFields(this SqlQuery query, params Field[] exclude)
    {
        ArgumentNullException.ThrowIfNull(query);

        var ext = (ISqlQueryExtensible)query;
        var row = ext.FirstIntoRow as IRow ?? throw new InvalidOperationException(
            "The query has no INTO row. Use the Into() method to specify a row before selecting its fields.");

        return SelectTableFields(query, row, exclude);
    }

    /// <summary>
    ///   Sets a field value with a parameter.
    /// </summary>
    /// <param name="self">
    ///   The query to set the field value on.
    /// </param>
    /// <param name="field">
    ///   The field name.
    /// </param>
    /// <param name="value">
    ///   The parameter value.
    /// </param>
    /// <returns>
    ///   The object itself.
    /// </returns>
    public static T Set<T>(this T self, IField field, object? value) where T : ISetFieldByStatement
    {
        var param = self.AddParam(value);
        self.SetTo(field.Name, param.Name);
        return self;
    }
}