namespace Serenity.Data;

/// <summary>
/// The names of the shared table that keeps the translations of the rows with a <see cref="SharedLocalizationAttribute"/>,
/// one row per record, field and language, in the database of those rows.
/// </summary>
/// <remarks>
/// The ID of a record is in the column of its kind (<see cref="EntityIdInt"/>, <see cref="EntityIdGuid"/> or
/// <see cref="EntityIdString"/>), and the other two have the placeholders <see cref="NoIntId"/>, <see cref="NoGuidId"/>
/// and <see cref="NoStringId"/>, so that none of them is null and the unique index over them works the same way on every
/// database. An entity type always has one kind of ID, so a placeholder never meets a real ID of the same entity type.
/// </remarks>
public static class DataTranslationTable
{
    /// <summary>The name of the table.</summary>
    public const string TableName = "loc_DataTranslations";
    /// <summary>The identity column.</summary>
    public const string TranslationId = "TranslationId";
    /// <summary>The type of the record, the row identifier of its row, e.g. "Northwind.Region".</summary>
    public const string EntityType = "EntityType";
    /// <summary>The ID of a record with an integer ID.</summary>
    public const string EntityIdInt = "EntityIdInt";
    /// <summary>The ID of a record with a GUID ID.</summary>
    public const string EntityIdGuid = "EntityIdGuid";
    /// <summary>The ID of a record with a string ID.</summary>
    public const string EntityIdString = "EntityIdString";
    /// <summary>The property name of the translated field.</summary>
    public const string FieldName = "FieldName";
    /// <summary>The language of the translation, e.g. "de" or "de-DE".</summary>
    public const string LanguageId = "LanguageId";
    /// <summary>The translation.</summary>
    public const string Value = "Value";
    /// <summary>The UTC time the translation was last changed.</summary>
    public const string UpdateDate = "UpdateDate";
    /// <summary>The ID of the user who last changed the translation.</summary>
    public const string UpdateUserId = "UpdateUserId";
    /// <summary>The username of the user who last changed the translation.</summary>
    public const string UpdateUsername = "UpdateUsername";

    /// <summary>The size of <see cref="EntityType"/>.</summary>
    public const int EntityTypeSize = 100;
    /// <summary>The size of <see cref="EntityIdString"/>.</summary>
    public const int EntityIdStringSize = 100;
    /// <summary>The size of <see cref="FieldName"/>.</summary>
    public const int FieldNameSize = 100;
    /// <summary>The size of <see cref="LanguageId"/>.</summary>
    public const int LanguageIdSize = 10;
    /// <summary>The size of <see cref="UpdateUsername"/>.</summary>
    public const int UpdateUsernameSize = 100;

    /// <summary>
    /// The value of <see cref="EntityIdInt"/> for a record whose ID is not an integer. It is not reserved: a record with
    /// the ID zero is kept with it too, as the entity type tells the two apart.
    /// </summary>
    public const long NoIntId = 0;
    /// <summary>The value of <see cref="EntityIdGuid"/> for a record whose ID is not a GUID.</summary>
    public static readonly Guid NoGuidId = Guid.Empty;
    /// <summary>
    /// The value of <see cref="EntityIdString"/> for a record whose ID is not a string. It is not empty, as Oracle stores
    /// an empty string as null.
    /// </summary>
    public const string NoStringId = "-";

    /// <summary>
    /// Gets the name of a column, in brackets, so that the dialect quotes it, e.g. for a database that is case
    /// sensitive.
    /// </summary>
    /// <param name="column">The column name.</param>
    public static string Quoted(string column) => "[" + column + "]";

    /// <summary>
    /// Gets the name of the column that keeps the IDs of a kind.
    /// </summary>
    /// <param name="kind">The kind of the ID.</param>
    public static string IdColumn(DataTranslationIdKind kind) => kind switch
    {
        DataTranslationIdKind.Int => EntityIdInt,
        DataTranslationIdKind.Guid => EntityIdGuid,
        _ => EntityIdString
    };
}
