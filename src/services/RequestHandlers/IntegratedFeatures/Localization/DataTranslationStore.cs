namespace Serenity.Data;

/// <summary>
/// Reads and writes the translations of the records of rows with a <see cref="SharedLocalizationAttribute"/> in
/// <see cref="DataTranslationTable"/>, on the connection of their database.
/// </summary>
public static class DataTranslationStore
{
    private static string Q(string column) => DataTranslationTable.Quoted(column);

    private static BaseCriteria RecordCriteria(SharedLocalizationInfo info, object idValue)
    {
        return new Criteria(Q(DataTranslationTable.EntityType)) == info.EntityType &
            new Criteria(Q(DataTranslationTable.IdColumn(info.IdKind))) == new ValueCriteria(idValue);
    }

    private static BaseCriteria KeyCriteria(SharedLocalizationInfo info, object idValue, string fieldName, string languageId)
    {
        return RecordCriteria(info, idValue) &
            new Criteria(Q(DataTranslationTable.FieldName)) == fieldName &
            new Criteria(Q(DataTranslationTable.LanguageId)) == languageId;
    }

    private static SqlQuery LoadQuery(IDbConnection connection, SharedLocalizationInfo info, object idValue)
    {
        return new SqlQuery()
            .Dialect(connection.GetDialect())
            .From(Q(DataTranslationTable.TableName))
            .Select(Q(DataTranslationTable.FieldName))
            .Select(Q(DataTranslationTable.LanguageId))
            .Select(Q(DataTranslationTable.Value))
            .Where(RecordCriteria(info, idValue));
    }

    private static DataTranslation Read(IDataReader reader)
    {
        return new DataTranslation(reader.GetString(0), reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetString(2));
    }

    /// <summary>
    /// Loads the translations of a record.
    /// </summary>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="info">The shared localization of the row.</param>
    /// <param name="id">The ID of the record.</param>
    public static List<DataTranslation> Load(IDbConnection connection, SharedLocalizationInfo info, object id)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ArgumentNullException.ThrowIfNull(info);
        var list = new List<DataTranslation>();
        LoadQuery(connection, info, info.ToIdValue(id)).ForEach(connection, reader => list.Add(Read(reader)));
        return list;
    }

    /// <summary>
    /// Loads the translations of a record.
    /// </summary>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="info">The shared localization of the row.</param>
    /// <param name="id">The ID of the record.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    public static async Task<List<DataTranslation>> LoadAsync(IDbConnection connection, SharedLocalizationInfo info, object id,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ArgumentNullException.ThrowIfNull(info);
        var list = new List<DataTranslation>();
        await LoadQuery(connection, info, info.ToIdValue(id)).ForEachAsync(connection, reader => list.Add(Read(reader)),
            cancellationToken: cancellationToken).ConfigureAwait(false);
        return list;
    }

    private static SqlUpdate UpdateQuery(IDbConnection connection, SharedLocalizationInfo info, object idValue,
        string fieldName, string languageId, string value, DataTranslationAudit audit)
    {
        return new SqlUpdate(Q(DataTranslationTable.TableName))
            .Dialect(connection.GetDialect())
            .Set(Q(DataTranslationTable.Value), value)
            .Set(Q(DataTranslationTable.UpdateDate), audit.Date)
            .Set(Q(DataTranslationTable.UpdateUserId), audit.UserId)
            .Set(Q(DataTranslationTable.UpdateUsername), audit.Username)
            .Where(KeyCriteria(info, idValue, fieldName, languageId));
    }

    private static SqlInsert InsertQuery(IDbConnection connection, SharedLocalizationInfo info, object idValue,
        string fieldName, string languageId, string value, DataTranslationAudit audit)
    {
        return new SqlInsert(Q(DataTranslationTable.TableName))
            .Dialect(connection.GetDialect())
            .Set(Q(DataTranslationTable.EntityType), info.EntityType)
            .Set(Q(DataTranslationTable.EntityIdInt), info.IdKind == DataTranslationIdKind.Int ? idValue : DataTranslationTable.NoIntId)
            .Set(Q(DataTranslationTable.EntityIdGuid), info.IdKind == DataTranslationIdKind.Guid ? idValue : DataTranslationTable.NoGuidId)
            .Set(Q(DataTranslationTable.EntityIdString), info.IdKind == DataTranslationIdKind.String ? idValue : DataTranslationTable.NoStringId)
            .Set(Q(DataTranslationTable.FieldName), fieldName)
            .Set(Q(DataTranslationTable.LanguageId), languageId)
            .Set(Q(DataTranslationTable.Value), value)
            .Set(Q(DataTranslationTable.UpdateDate), audit.Date)
            .Set(Q(DataTranslationTable.UpdateUserId), audit.UserId)
            .Set(Q(DataTranslationTable.UpdateUsername), audit.Username);
    }

    private static SqlDelete DeleteQuery(BaseCriteria where)
    {
        // the brackets are converted to the quotes of the dialect of the connection when the command is created
        return new SqlDelete(Q(DataTranslationTable.TableName)).Where(where);
    }

    private static void ValidateKey(SharedLocalizationInfo info, string fieldName, string languageId)
    {
        ArgumentNullException.ThrowIfNull(info);
        ArgumentException.ThrowIfNullOrEmpty(fieldName);
        ArgumentException.ThrowIfNullOrEmpty(languageId);
        if (info.FindField(fieldName) is null)
            throw new ArgumentOutOfRangeException(nameof(fieldName), fieldName, "The field is not localizable!");
    }

    /// <summary>
    /// Sets the translation of a field of a record, or removes it when the value is null or white space.
    /// </summary>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="info">The shared localization of the row.</param>
    /// <param name="id">The ID of the record.</param>
    /// <param name="fieldName">The name of the field, see <see cref="SharedLocalizationInfo.GetFieldName"/>.</param>
    /// <param name="languageId">The language.</param>
    /// <param name="value">The translation, or null to remove it.</param>
    /// <param name="audit">Who changes it and when.</param>
    public static void Set(IDbConnection connection, SharedLocalizationInfo info, object id, string fieldName, string languageId,
        string? value, DataTranslationAudit audit)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ValidateKey(info, fieldName, languageId);
        var idValue = info.ToIdValue(id);

        if (string.IsNullOrWhiteSpace(value))
        {
            DeleteQuery(KeyCriteria(info, idValue, fieldName, languageId)).Execute(connection, ExpectedRows.Ignore);
            return;
        }

        if (UpdateQuery(connection, info, idValue, fieldName, languageId, value, audit).Execute(connection, ExpectedRows.Ignore) == 0)
            InsertQuery(connection, info, idValue, fieldName, languageId, value, audit).Execute(connection);
    }

    /// <summary>
    /// Sets the translation of a field of a record, or removes it when the value is null or white space.
    /// </summary>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="info">The shared localization of the row.</param>
    /// <param name="id">The ID of the record.</param>
    /// <param name="fieldName">The name of the field, see <see cref="SharedLocalizationInfo.GetFieldName"/>.</param>
    /// <param name="languageId">The language.</param>
    /// <param name="value">The translation, or null to remove it.</param>
    /// <param name="audit">Who changes it and when.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    public static async Task SetAsync(IDbConnection connection, SharedLocalizationInfo info, object id, string fieldName,
        string languageId, string? value, DataTranslationAudit audit, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ValidateKey(info, fieldName, languageId);
        var idValue = info.ToIdValue(id);

        if (string.IsNullOrWhiteSpace(value))
        {
            await DeleteQuery(KeyCriteria(info, idValue, fieldName, languageId))
                .ExecuteAsync(connection, ExpectedRows.Ignore, cancellationToken: cancellationToken).ConfigureAwait(false);
            return;
        }

        if (await UpdateQuery(connection, info, idValue, fieldName, languageId, value, audit)
            .ExecuteAsync(connection, ExpectedRows.Ignore, cancellationToken: cancellationToken).ConfigureAwait(false) == 0)
            await InsertQuery(connection, info, idValue, fieldName, languageId, value, audit)
                .ExecuteAsync(connection, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Removes all the translations of a record, e.g. when it is deleted.
    /// </summary>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="info">The shared localization of the row.</param>
    /// <param name="id">The ID of the record.</param>
    /// <returns>The number of the translations removed.</returns>
    public static int DeleteAll(IDbConnection connection, SharedLocalizationInfo info, object id)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ArgumentNullException.ThrowIfNull(info);
        return DeleteQuery(RecordCriteria(info, info.ToIdValue(id))).Execute(connection, ExpectedRows.Ignore);
    }

    /// <summary>
    /// Removes all the translations of a record, e.g. when it is deleted.
    /// </summary>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="info">The shared localization of the row.</param>
    /// <param name="id">The ID of the record.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    /// <returns>The number of the translations removed.</returns>
    public static Task<int> DeleteAllAsync(IDbConnection connection, SharedLocalizationInfo info, object id,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(connection);
        ArgumentNullException.ThrowIfNull(info);
        return DeleteQuery(RecordCriteria(info, info.ToIdValue(id)))
            .ExecuteAsync(connection, ExpectedRows.Ignore, cancellationToken: cancellationToken);
    }

    private const int ApplyChunkSize = 500;

    private sealed record ApplyPlan(SharedLocalizationInfo Info, Dictionary<object, List<IRow>> RowsById, string[] Languages,
        HashSet<Field> Fields, Dictionary<(object Id, string Field), (int Rank, string Value)> Best);

    private static ApplyPlan? PlanApply<TRow>(IEnumerable<TRow> rows, IEnumerable<string> languages, IEnumerable<Field>? fields)
        where TRow : class, IRow
    {
        ArgumentNullException.ThrowIfNull(rows);
        ArgumentNullException.ThrowIfNull(languages);
        var info = SharedLocalizationInfo.For(typeof(TRow)) ?? throw new ArgumentException(string.Format(CultureInfo.InvariantCulture,
            "Row type '{0}' doesn't have a [SharedLocalization] attribute!", typeof(TRow).FullName));

        var languageList = languages.Where(x => !string.IsNullOrEmpty(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var rowsById = new Dictionary<object, List<IRow>>();
        foreach (var row in rows)
        {
            if (row is null || info.IdField.AsObject(row) is not { } id)
                continue;
            var idValue = info.ToIdValue(id);
            if (!rowsById.TryGetValue(idValue, out var list))
                rowsById[idValue] = list = [];
            list.Add(row);
        }

        var fieldSet = new HashSet<Field>(fields is null ? info.Fields : fields.Where(x => info.GetFieldName(x) is not null));
        if (rowsById.Count == 0 || languageList.Length == 0 || fieldSet.Count == 0)
            return null;

        return new ApplyPlan(info, rowsById, languageList, fieldSet, []);
    }

    private static SqlQuery ApplyQuery(IDbConnection connection, ApplyPlan plan, IEnumerable<object> ids)
    {
        var idColumn = Q(DataTranslationTable.IdColumn(plan.Info.IdKind));
        return new SqlQuery()
            .Dialect(connection.GetDialect())
            .From(Q(DataTranslationTable.TableName))
            .Select(idColumn)
            .Select(Q(DataTranslationTable.FieldName))
            .Select(Q(DataTranslationTable.LanguageId))
            .Select(Q(DataTranslationTable.Value))
            .Where(new Criteria(Q(DataTranslationTable.EntityType)) == plan.Info.EntityType &
                new Criteria(idColumn).In(ids) &
                new Criteria(Q(DataTranslationTable.LanguageId)).In(plan.Languages));
    }

    private static void Collect(ApplyPlan plan, IDataReader reader)
    {
        if (reader.IsDBNull(3) || reader.GetString(3) is not { Length: > 0 } value)
            return;

        var rank = Array.FindIndex(plan.Languages, x => string.Equals(x, reader.GetString(2), StringComparison.OrdinalIgnoreCase));
        if (rank < 0)
            return;

        var key = (plan.Info.ToIdValue(reader.GetValue(0)), reader.GetString(1));
        if (!plan.Best.TryGetValue(key, out var best) || rank < best.Rank)
            plan.Best[key] = (rank, value);
    }

    private static void Apply(ApplyPlan plan)
    {
        foreach (var ((id, fieldName), (_, value)) in plan.Best)
        {
            if (plan.Info.FindField(fieldName) is not { } field || !plan.Fields.Contains(field) ||
                !plan.RowsById.TryGetValue(id, out var rows))
                continue;
            foreach (var row in rows)
                field.AsObject(row, value);
        }
    }

    /// <summary>
    /// Replaces the localizable fields of rows that were loaded without the list handler, e.g. with
    /// <c>connection.List</c> in a custom service, with their translations in the first of the languages that has one,
    /// with one query for all the rows. A field without a translation keeps its value.
    /// </summary>
    /// <typeparam name="TRow">The row type, which must have a <see cref="SharedLocalizationAttribute"/>.</typeparam>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="rows">The rows, which must have their ID.</param>
    /// <param name="languages">The languages in the order they are looked up, see <see cref="DataTranslationLanguages"/>.</param>
    /// <param name="fields">The localizable fields to translate, e.g. the ones the rows were loaded with, or null for all
    /// of them. A field that was not loaded would get a value otherwise.</param>
    public static void ApplyTranslations<TRow>(IDbConnection connection, IEnumerable<TRow> rows, IEnumerable<string> languages,
        IEnumerable<Field>? fields = null) where TRow : class, IRow
    {
        ArgumentNullException.ThrowIfNull(connection);
        if (PlanApply(rows, languages, fields) is not { } plan)
            return;

        foreach (var chunk in plan.RowsById.Keys.Chunk(ApplyChunkSize))
            ApplyQuery(connection, plan, chunk).ForEach(connection, reader => Collect(plan, reader));

        Apply(plan);
    }

    /// <summary>
    /// Replaces the localizable fields of rows that were loaded without the list handler, e.g. with
    /// <c>connection.List</c> in a custom service, with their translations in the first of the languages that has one,
    /// with one query for all the rows. A field without a translation keeps its value.
    /// </summary>
    /// <typeparam name="TRow">The row type, which must have a <see cref="SharedLocalizationAttribute"/>.</typeparam>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="rows">The rows, which must have their ID.</param>
    /// <param name="languages">The languages in the order they are looked up, see <see cref="DataTranslationLanguages"/>.</param>
    /// <param name="fields">The localizable fields to translate, e.g. the ones the rows were loaded with, or null for all
    /// of them. A field that was not loaded would get a value otherwise.</param>
    /// <param name="cancellationToken">The cancellation token.</param>
    public static async Task ApplyTranslationsAsync<TRow>(IDbConnection connection, IEnumerable<TRow> rows,
        IEnumerable<string> languages, IEnumerable<Field>? fields = null, CancellationToken cancellationToken = default)
        where TRow : class, IRow
    {
        ArgumentNullException.ThrowIfNull(connection);
        if (PlanApply(rows, languages, fields) is not { } plan)
            return;

        foreach (var chunk in plan.RowsById.Keys.Chunk(ApplyChunkSize))
            await ApplyQuery(connection, plan, chunk).ForEachAsync(connection, reader => Collect(plan, reader),
                cancellationToken: cancellationToken).ConfigureAwait(false);

        Apply(plan);
    }
}
