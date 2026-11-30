namespace Serenity.Data;

/// <summary>
/// Indicates whether the entity is audit logged: with no argument or true, it is, and with false, it is not, e.g. a
/// table of a log or a queue when the audit log logs all the entities but the ones that opt out. The configuration of
/// the audit log can still include or exclude an entity whatever its attribute says.
/// This feature is only available in premium app.
/// </summary>
/// <seealso cref="Attribute" />
/// <remarks>
/// Initializes a new instance of the <see cref="DataAuditLogAttribute"/> class.
/// </remarks>
/// <param name="value">Whether the entity is audit logged, true by default.</param>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class DataAuditLogAttribute(bool value = true) : Attribute
{
    /// <summary>
    /// Gets whether the entity is audit logged.
    /// </summary>
    public bool Value { get; } = value;
}
