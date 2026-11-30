namespace Serenity.Data.Mapping;

/// <summary>
/// Indicates if the field is audited. For DataAuditLog, all fields are audited by default,
/// but if the field has [Audited(false)] it will not be logged. With <c>[Audited(KeepValues = false)]</c>, a change of
/// the field is logged, but not its values, e.g. for a field whose values are private, like the ones named like a
/// password or a secret, which are treated so anyway.
/// </summary>
/// <seealso cref="Attribute" />
/// <remarks>
/// Initializes a new instance of the attribute.
/// </remarks>
[AttributeUsage(AttributeTargets.Property, AllowMultiple = false)]
public class AuditedAttribute(bool value = true) : Attribute
{
    /// <summary>
    /// Gets the value of the attribute.
    /// </summary>
    public bool Value { get; } = value;

    /// <summary>
    /// Gets or sets whether the old and the new values of a change of the field are kept, true by default. When false,
    /// only that the field changed is logged.
    /// </summary>
    public bool KeepValues { get; set; } = true;
}