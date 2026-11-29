namespace Serenity.Services;

/// <summary>
/// Replaces the fields of rows with a <see cref="LocalizationRowAttribute"/> that were loaded without the list handler,
/// e.g. by a lookup script, with their translations in the localization table of the row, like
/// <see cref="DataTranslationStore.ApplyTranslations"/> does for the rows with a <see cref="SharedLocalizationAttribute"/>.
/// </summary>
public static class LocalizationRowTranslations
{
    private const int ChunkSize = 500;

    /// <summary>
    /// Replaces the localizable fields of the rows with their translations in the first of the languages that has one,
    /// with one query for all the rows. A field without a translation keeps its value.
    /// </summary>
    /// <typeparam name="TRow">The row type, which must have a <see cref="LocalizationRowAttribute"/>.</typeparam>
    /// <param name="connection">The connection to the database of the row.</param>
    /// <param name="rows">The rows, which must have their ID.</param>
    /// <param name="languages">The languages in the order they are looked up, see <see cref="DataTranslationLanguages"/>.</param>
    /// <param name="fields">The fields to translate, e.g. the ones the rows were loaded with, or null for all the fields
    /// that the localization row has. A field that was not loaded would get a value otherwise.</param>
    public static void Apply<TRow>(IDbConnection connection, IEnumerable<TRow> rows, IEnumerable<string> languages,
        IEnumerable<Field>? fields = null) where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(connection);
        ArgumentNullException.ThrowIfNull(rows);
        ArgumentNullException.ThrowIfNull(languages);

        var attr = typeof(TRow).GetCustomAttribute<LocalizationRowAttribute>() ?? throw new ArgumentException(string.Format(
            CultureInfo.InvariantCulture, "Row type '{0}' doesn't have a [LocalizationRow] attribute!", typeof(TRow).FullName));

        var row = new TRow();
        if (row is not IIdRow || Activator.CreateInstance(attr.LocalizationRow) is not ILocalizationRow localRow)
            throw new ArgumentException(string.Format(CultureInfo.InvariantCulture,
                "Row type '{0}' or its localization row can't be localized!", typeof(TRow).FullName));

        var idField = row.GetIdField();
        var foreignKey = localRow.FindFieldByPropertyOrFieldName(attr.MappedIdField ?? idField.PropertyName ?? idField.Name) ??
            throw new ArgumentException(string.Format(CultureInfo.InvariantCulture,
                "The localization row of '{0}' doesn't have the field of its ID!", typeof(TRow).FullName));

        var rowPrefixLength = PrefixHelper.DeterminePrefixLength(row.EnumerateTableFields(), x => x.Name);
        var localPrefixLength = PrefixHelper.DeterminePrefixLength(localRow.EnumerateTableFields(), x => x.Name);
        var matches = (fields ?? row.GetFields())
            .Where(x => !ReferenceEquals(x, idField))
            .Select(x => (Field: x, Match: LocalizationBehavior.GetLocalizationMatch(x, localRow, localPrefixLength, rowPrefixLength)))
            .Where(x => x.Match is not null)
            .Select(x => (x.Field, Match: x.Match!))
            .ToArray();

        var languageList = languages.Where(x => !string.IsNullOrEmpty(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        string Key(object id) => Convert.ToString(id, CultureInfo.InvariantCulture) ?? "";
        var rowsById = rows.Where(x => x is not null && idField.AsObject(x) is not null)
            .GroupBy(x => Key(idField.AsObject(x)!))
            .ToDictionary(x => x.Key, x => x.ToList());

        if (matches.Length == 0 || languageList.Length == 0 || rowsById.Count == 0)
            return;

        var best = new Dictionary<(string Id, Field Field), (int Rank, object Value)>();
        var cultureField = localRow.CultureIdField;
        foreach (var chunk in rowsById.Values.Select(x => idField.AsObject(x[0])!).Chunk(ChunkSize))
        {
            var loader = localRow.CreateNew();
            var query = new SqlQuery()
                .Dialect(connection.GetDialect())
                .From(loader)
                .Select(foreignKey)
                .Select(cultureField);
            foreach (var match in matches)
                query.Select(match.Match);
            query.Where(foreignKey.In(chunk) & cultureField.In(languageList));

            query.ForEach(connection, () =>
            {
                var rank = Array.FindIndex(languageList, x => string.Equals(x, cultureField[loader], StringComparison.OrdinalIgnoreCase));
                if (rank < 0 || foreignKey.AsObject(loader) is not { } id)
                    return;

                foreach (var (field, match) in matches)
                {
                    var value = match.AsObject(loader);
                    if (value is null || value is string { Length: 0 })
                        continue;

                    var key = (Key(id), field);
                    if (!best.TryGetValue(key, out var current) || rank < current.Rank)
                        best[key] = (rank, value);
                }
            });
        }

        foreach (var ((id, field), (_, value)) in best)
        {
            if (rowsById.TryGetValue(id, out var list))
                foreach (var item in list)
                    field.AsObject(item, value);
        }
    }
}
