namespace Serenity.Data;

/// <summary>
/// The kind of the ID of a row whose translations are in the shared table, which decides the column of
/// <see cref="DataTranslationTable"/> its ID is kept in.
/// </summary>
public enum DataTranslationIdKind
{
    /// <summary>A <see cref="short"/>, <see cref="int"/> or <see cref="long"/> ID, in <see cref="DataTranslationTable.EntityIdInt"/>.</summary>
    Int,
    /// <summary>A <see cref="Guid"/> ID, in <see cref="DataTranslationTable.EntityIdGuid"/>.</summary>
    Guid,
    /// <summary>A <see cref="string"/> ID, in <see cref="DataTranslationTable.EntityIdString"/>.</summary>
    String
}
