namespace Serenity.Data.Mapping;

/// <summary>
/// Marks the property so that it should be included in lookup by default.
/// </summary>
/// <seealso cref="Attribute" />
[AttributeUsage(AttributeTargets.Property, AllowMultiple = false)]
public sealed class LookupIncludeAttribute : Attribute
{
    /// <summary>
    /// Set this to <c>true</c> to have the property in the lookup script of the row also when its read permission is not the
    /// one of the lookup. All users of a lookup script get the same content, so by default it leaves out such a property,
    /// including the name property, for everyone. With this, whoever can read the lookup sees its values, so use it only
    /// where that is intended. It doesn't change what the services return, and has no effect for the ones that are never
    /// selected, e.g. a password hash.
    /// </summary>
    public bool IgnoreReadPermission { get; set; }
}