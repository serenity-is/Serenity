namespace Serenity.Data;

/// <summary>
/// Indicates whether the records of the entity have notes, a conversation of the users about a record, e.g. in the
/// Notes tab of its dialog: with no argument or true, they have, and with false, they have not. The configuration of
/// the notes can still include or exclude an entity whatever its attribute says.
/// This feature is only available in premium app.
/// </summary>
/// <param name="value">Whether the records of the entity have notes, true by default.</param>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class EntityNotesAttribute(bool value = true) : Attribute
{
    /// <summary>
    /// Gets whether the records of the entity have notes.
    /// </summary>
    public bool Value { get; } = value;
}
