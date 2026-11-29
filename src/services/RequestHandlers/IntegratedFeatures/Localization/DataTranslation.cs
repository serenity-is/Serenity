namespace Serenity.Data;

/// <summary>
/// A translation of a field of a record in <see cref="DataTranslationTable"/>.
/// </summary>
/// <param name="FieldName">The name of the field, its property name.</param>
/// <param name="LanguageId">The language.</param>
/// <param name="Value">The translation.</param>
public record DataTranslation(string FieldName, string LanguageId, string? Value);
