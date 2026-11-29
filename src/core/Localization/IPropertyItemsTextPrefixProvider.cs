namespace Serenity.Abstractions;

/// <summary>
/// An interface implemented by type attributes whose classes have property items, e.g. a form, the columns of a
/// grid or the options of something, to tell the prefix of the local text keys that the texts of their properties
/// imply. The display name of a property then has the key <c>prefix + PropertyName</c>, its hint
/// <c>prefix + PropertyName + "_Hint"</c> and so on, with the texts of the attributes as their defaults, see
/// <see cref="Localization.PropertyItemsLocalTextRegistration"/>.
/// </summary>
public interface IPropertyItemsTextPrefixProvider
{
    /// <summary>
    /// Gets the prefix of the local text keys of the property items of a type, which ends with a dot, e.g.
    /// <c>Forms.Northwind.Customer.</c>, or null when the type has none.
    /// </summary>
    /// <param name="type">The type that has the attribute.</param>
    string? GetPropertyItemsTextPrefix(Type type);
}
