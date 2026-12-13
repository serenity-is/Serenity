namespace Serenity.Data;

/// <summary>
/// Lets the assistant read, filter, sort, group and sum by the property of a row that has an
/// <see cref="AIAssistantDataAttribute"/>. Its values are sent to the provider of the model, only for the users who have the
/// permission to read them. The ID and the name of the record are always included, so they don't need it.
/// This feature is only available in premium app.
/// </summary>
[AttributeUsage(AttributeTargets.Property, AllowMultiple = false)]
public sealed class AIAssistantIncludeAttribute : Attribute
{
    /// <summary>
    /// Gets or sets what the model should know about the values and can't tell from the title, in English, e.g. "Without the
    /// freight".
    /// </summary>
    public string? Description { get; set; }
}
