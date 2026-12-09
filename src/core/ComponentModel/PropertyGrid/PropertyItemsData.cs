namespace Serenity.ComponentModel;

/// <summary>
/// The data format of a property items script (form or columns).
/// </summary>
public class PropertyItemsData
{
    /// <summary>
    /// List of items.
    /// </summary>
    [JsonPropertyName("items")]
    [Newtonsoft.Json.JsonProperty("items")]
    public List<PropertyItem>? Items { get; set; }

    /// <summary>
    /// List of additional items that are not directly included in the form / columns.
    /// These usually include join key fields.
    /// </summary>
    [JsonPropertyName("additionalItems")]
    [Newtonsoft.Json.JsonProperty("additionalItems")]
    public List<PropertyItem>? AdditionalItems { get; set; }

    /// <summary>
    /// Optional revision number for the property items (0 or null means no revision).
    /// </summary>
    [JsonPropertyName("revision")]
    [Newtonsoft.Json.JsonProperty("revision")]
    public int? Revision { get; set; }

    /// <summary>
    /// The record views of the columns class as a whole, e.g. a card view that is an alternate view of the rows of the
    /// grid, from the <see cref="RecordViewTypeAttribute"/>s on the class. The ones of a property are on its item.
    /// </summary>
    [JsonPropertyName("recordViews")]
    [Newtonsoft.Json.JsonProperty("recordViews")]
    public List<RecordViewInfo>? RecordViews { get; set; }

    /// <summary>
    /// Where the labels of the fields of the form are, from the <see cref="LabelPlacementAttribute"/> on the class, see
    /// <see cref="LabelPlacements"/>. Null leaves it to the default of the client.
    /// </summary>
    [JsonPropertyName("labelPlacement")]
    [Newtonsoft.Json.JsonProperty("labelPlacement")]
    public string? LabelPlacement { get; set; }
}