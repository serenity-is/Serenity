namespace Serenity.Web;

/// <summary>
/// A lookup script that tells which of its fields are left out, as they need another permission than the lookup.
/// </summary>
internal interface ILookupLeftOutFields
{
    /// <summary>
    /// Gets the fields with a <see cref="LookupIncludeAttribute"/> that are left out because of their read permissions.
    /// </summary>
    IReadOnlyList<Field> GetLeftOutFields();
}
