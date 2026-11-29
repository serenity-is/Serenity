using System.Collections.Concurrent;

namespace Serenity.Data;

/// <summary>
/// What is known about the shared localization of a row type with a <see cref="SharedLocalizationAttribute"/>: its entity
/// type, the kind of its ID and its localizable fields. <see cref="For"/> gives it, once per row type.
/// </summary>
public sealed class SharedLocalizationInfo
{
    private static readonly ConcurrentDictionary<Type, SharedLocalizationInfo?> cache = new();

    private readonly Dictionary<Field, string> fieldNames;
    private readonly Dictionary<string, Field> fieldsByName;

    private SharedLocalizationInfo(Type rowType, SharedLocalizationAttribute attribute)
    {
        RowType = rowType;
        Attribute = attribute;

        if (rowType.GetCustomAttribute<LocalizationRowAttribute>() is not null)
            throw new InvalidProgramException(string.Format(CultureInfo.InvariantCulture,
                "Row type '{0}' has both a [SharedLocalization] and a [LocalizationRow] attribute. Use only one of them!",
                rowType.FullName));

        if (Activator.CreateInstance(rowType) is not IIdRow row)
            throw new InvalidProgramException(string.Format(CultureInfo.InvariantCulture,
                "Row type '{0}' has a [SharedLocalization] attribute, but it doesn't implement IIdRow!", rowType.FullName));

        EntityType = row.Fields.RowIdentifier;
        if (EntityType.Length > DataTranslationTable.EntityTypeSize)
            throw new InvalidProgramException(string.Format(CultureInfo.InvariantCulture,
                "Row type '{0}' has a [SharedLocalization] attribute, but its row identifier '{1}' is longer than {2} characters!",
                rowType.FullName, EntityType, DataTranslationTable.EntityTypeSize));

        IdField = row.GetIdField();
        IdKind = IdField switch
        {
            Int16Field or Int32Field or Int64Field => DataTranslationIdKind.Int,
            GuidField => DataTranslationIdKind.Guid,
            StringField => DataTranslationIdKind.String,
            _ => throw new InvalidProgramException(string.Format(CultureInfo.InvariantCulture,
                "Row type '{0}' has a [SharedLocalization] attribute, but the type of its ID field ({1}) is not supported. " +
                "The ID must be a short, int, long, Guid or string!", rowType.FullName, IdField.GetType().Name))
        };

        fieldNames = [];
        fieldsByName = new(StringComparer.OrdinalIgnoreCase);
        foreach (var field in row.Fields)
        {
            if (field.GetAttribute<LocalizableAttribute>()?.IsLocalizable != true)
                continue;

            if (ReferenceEquals(field, IdField) || field is not StringField || !field.IsTableField())
                throw new InvalidProgramException(string.Format(CultureInfo.InvariantCulture,
                    "Field '{0}' of row type '{1}' has a [Localizable(true)] attribute, but only the string table fields other " +
                    "than the ID can be localized with [SharedLocalization]!", field.PropertyName ?? field.Name, rowType.FullName));

            var name = field.PropertyName ?? field.Name;
            if (name.Length > DataTranslationTable.FieldNameSize)
                throw new InvalidProgramException(string.Format(CultureInfo.InvariantCulture,
                    "Field '{0}' of row type '{1}' can't be localized, as its name is longer than {2} characters!",
                    name, rowType.FullName, DataTranslationTable.FieldNameSize));

            fieldNames[field] = name;
            fieldsByName[name] = field;
        }

        Fields = [.. fieldNames.Keys];
    }

    /// <summary>
    /// Gets the shared localization of a row type, or null when it doesn't have a <see cref="SharedLocalizationAttribute"/>.
    /// </summary>
    /// <param name="rowType">The row type.</param>
    /// <exception cref="InvalidProgramException">The row type has the attribute, but it can't be localized this way, e.g.
    /// as its ID is not of a supported type.</exception>
    public static SharedLocalizationInfo? For(Type? rowType)
    {
        if (rowType is null || !typeof(IRow).IsAssignableFrom(rowType))
            return null;

        return cache.GetOrAdd(rowType, static type =>
            type.GetCustomAttribute<SharedLocalizationAttribute>() is { } attr ? new SharedLocalizationInfo(type, attr) : null);
    }

    /// <summary>The row type.</summary>
    public Type RowType { get; }

    /// <summary>The attribute of the row type.</summary>
    public SharedLocalizationAttribute Attribute { get; }

    /// <summary>The entity type the translations of the row are kept by, its row identifier, e.g. "Northwind.Region".</summary>
    public string EntityType { get; }

    /// <summary>The ID field of the row.</summary>
    public Field IdField { get; }

    /// <summary>The kind of the ID of the row, which decides the column its ID is kept in.</summary>
    public DataTranslationIdKind IdKind { get; }

    /// <summary>The localizable fields of the row.</summary>
    public IReadOnlyList<Field> Fields { get; }

    /// <summary>
    /// Gets the name a field is kept by in the table, its property name, or null when it is not localizable.
    /// </summary>
    /// <param name="field">A field of the row.</param>
    public string? GetFieldName(Field field) => fieldNames.TryGetValue(field, out var name) ? name : null;

    /// <summary>
    /// Finds the localizable field that is kept by a name.
    /// </summary>
    /// <param name="fieldName">The name of the field in the table.</param>
    public Field? FindField(string fieldName) => fieldsByName.TryGetValue(fieldName, out var field) ? field : null;

    /// <summary>
    /// Converts an ID of the row to the value of its column in the table: a <see cref="long"/>, a <see cref="Guid"/> or a
    /// <see cref="string"/>.
    /// </summary>
    /// <param name="id">The ID.</param>
    public object ToIdValue(object id)
    {
        ArgumentNullException.ThrowIfNull(id);
        return IdKind switch
        {
            DataTranslationIdKind.Int => Convert.ToInt64(id, CultureInfo.InvariantCulture),
            DataTranslationIdKind.Guid => id switch
            {
                Guid guid => guid,
                byte[] { Length: 16 } bytes => new Guid(bytes),
                _ => Guid.Parse(Convert.ToString(id, CultureInfo.InvariantCulture)!)
            },
            _ => Convert.ToString(id, CultureInfo.InvariantCulture)!
        };
    }
}
