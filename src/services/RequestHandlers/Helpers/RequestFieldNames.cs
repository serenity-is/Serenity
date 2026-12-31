namespace Serenity.Services;

/// <summary>
/// Matches the names of the columns in requests with fields, where the column name of one property can be the name of another one.
/// </summary>
internal static class RequestFieldNames
{
    /// <summary>
    /// Whether a list of names, e.g. the included columns of a request, has a field, by the name of its property or its column. A
    /// name that is the one of another property is only for that one.
    /// </summary>
    /// <param name="names">The names, if any.</param>
    /// <param name="field">The field.</param>
    public static bool HasField(this ICollection<string>? names, Field field)
    {
        return names != null &&
            ((field.PropertyName != null && names.Contains(field.PropertyName)) ||
             (names.Contains(field.Name) && !IsOfOtherProperty(field)));
    }

    /// <summary>
    /// Whether the column name of a field is the name of another property of its row.
    /// </summary>
    /// <param name="field">The field.</param>
    public static bool IsOfOtherProperty(Field field)
    {
        return field.Fields?.FindFieldByPropertyName(field.Name) is { } other && !ReferenceEquals(other, field);
    }
}
