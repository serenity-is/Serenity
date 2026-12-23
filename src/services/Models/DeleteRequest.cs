
namespace Serenity.Services;

/// <summary>
/// Service object for delete requests
/// </summary>
public class DeleteRequest : ServiceRequest
{
    /// <summary>
    /// The ID of the entity to delete.
    /// </summary>
    public object? EntityId { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether the display orders of the remaining records in the group should
    /// be left as they are. This is a server side only option and is ignored in client JSON, intended for services
    /// that delete all records of the group.
    /// </summary>
    [Newtonsoft.Json.JsonIgnore]
    [JsonIgnore]
    public bool IgnoreDisplayOrder { get; set; }
}