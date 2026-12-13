namespace Serenity.Data;

/// <summary>
/// Lets the assistant read the records of the entity for the users who can read them, to answer their questions. The records
/// come from the list handler of the row, with the permissions of the user. What only the endpoint of the row has, e.g.
/// another permission on its action, does not apply, so don't add it to a row like that.
/// <para>
/// The values of its ID, its name, and the properties with <see cref="AIAssistantIncludeAttribute"/> are sent to the provider
/// of the model. The other ones are not used in any way.
/// </para>
/// This feature is only available in premium app.
/// </summary>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false, Inherited = false)]
public sealed class AIAssistantDataAttribute : Attribute
{
    /// <summary>
    /// Gets or sets what the model should know about the records, in English, e.g. "An order is late when it has no
    /// shipped date and its required date has passed." What is about a single field can be in the one of its
    /// <see cref="AIAssistantIncludeAttribute"/>.
    /// </summary>
    public string? Description { get; set; }
}
