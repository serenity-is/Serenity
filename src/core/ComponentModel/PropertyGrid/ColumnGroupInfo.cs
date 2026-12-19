namespace Serenity.ComponentModel;

/// <summary>
/// A group of columns that the column of a <see cref="PropertyItem"/> is in, see <see cref="ColumnGroupAttribute"/>.
/// </summary>
public class ColumnGroupInfo
{
    /// <summary>
    /// Gets or sets the id of the group, which is its path, e.g. "2026/Q1". Adjacent columns whose groups have the same id share the header.
    /// </summary>
    [Newtonsoft.Json.JsonProperty("id")]
    [JsonPropertyName("id")]
    public string Id { get; set; } = null!;

    /// <summary>
    /// Gets or sets the title of the group, or its local text key.
    /// </summary>
    [Newtonsoft.Json.JsonProperty("title")]
    [JsonPropertyName("title")]
    public string? Title { get; set; }

    /// <summary>
    /// Gets or sets the tooltip of the header of the group, or its local text key.
    /// </summary>
    [Newtonsoft.Json.JsonProperty("hint")]
    [JsonPropertyName("hint")]
    public string? Hint { get; set; }

    /// <summary>
    /// Gets or sets the CSS class of the header of the group.
    /// </summary>
    [Newtonsoft.Json.JsonProperty("headerCssClass")]
    [JsonPropertyName("headerCssClass")]
    public string? HeaderCssClass { get; set; }
}
