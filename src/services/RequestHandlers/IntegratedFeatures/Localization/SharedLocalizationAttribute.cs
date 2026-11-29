namespace Serenity.Data;

/// <summary>
/// Keeps the translations of the row in the shared <c>loc_DataTranslations</c> table of its database, see
/// <see cref="DataTranslationTable"/>, instead of a localization table of its own like <see cref="LocalizationRowAttribute"/>.
/// The fields to translate are the string table fields with a <c>[Localizable(true)]</c> attribute. The row must have an
/// ID of type <see cref="short"/>, <see cref="int"/>, <see cref="long"/>, <see cref="Guid"/> or <see cref="string"/>.
/// </summary>
/// <remarks>
/// The table is created by the <c>DataTranslationsMigration</c> of Serenity.Extensions in each database that has such
/// rows. The list handler returns the translations when the request asks for them (<c>ListRequest.Localize</c>, available
/// with Pro.Extensions), also in the fields of other rows whose <c>[Origin]</c> is a localizable field of this row.
/// </remarks>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class SharedLocalizationAttribute : Attribute
{
    /// <summary>
    /// If set to true, the list handler (available in Pro.Extensions package) returns the translated values in the
    /// language of the user when <c>ListRequest.Localize</c> is not set, also in the fields of other rows whose
    /// <c>[Origin]</c> is a localizable field of this row. <c>ListRequest.Localize</c> must then be an empty string to get
    /// the original values. The lookup script of the row is translated too, once for each language. Leave it false when
    /// code finds the records by their text, e.g. a lookup item by its name.
    /// </summary>
    public bool LocalizeListByDefault { get; set; }
}
