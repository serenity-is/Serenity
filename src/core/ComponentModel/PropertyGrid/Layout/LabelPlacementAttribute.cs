namespace Serenity.ComponentModel;

/// <summary>
/// Sets where the labels of the fields of a form are: beside the editors, which is the default unless the application
/// changes it (<c>PropertyGrid.defaultOptions.labelPlacement</c> of the client), or over them, which suits a form
/// whose fields are in columns, e.g. with <see cref="HalfWidthAttribute"/>. It goes on the form class.
/// </summary>
/// <param name="value">The placement, see <see cref="LabelPlacements"/>.</param>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class LabelPlacementAttribute(string value) : Attribute
{
    /// <summary>
    /// The placement, see <see cref="LabelPlacements"/>.
    /// </summary>
    public string Value { get; } = value;
}
