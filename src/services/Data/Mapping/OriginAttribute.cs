namespace Serenity.Data.Mapping;

/// <summary>
/// Specifies that this column belongs to another table.
/// </summary>
[AttributeUsage(AttributeTargets.Property | AttributeTargets.Class, AllowMultiple = false, Inherited = false)]
public class OriginAttribute : Attribute
{
    /// <summary>
    /// Initializes a new instance of the <see cref="OriginAttribute"/> class.
    /// </summary>
    /// <param name="join">The join alias or the property name to read join
    /// key via LeftJoin attribute.</param>
    public OriginAttribute(string join)
    {
        Join = !string.IsNullOrEmpty(join) ? join : throw new ArgumentNullException(nameof(join));
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="OriginAttribute"/> class.
    /// </summary>
    /// <param name="join">The join alias.</param>
    /// <param name="property">The property.</param>
    public OriginAttribute(string join, string property)
    {
        Join = !string.IsNullOrEmpty(join) ? join : throw new ArgumentNullException(nameof(join));
        Property = !string.IsNullOrEmpty(property) ? property : throw new ArgumentNullException(nameof(property));
    }

    /// <summary>
    /// Gets the join alias or the property name of the field to read join alias from 
    /// via LeftJoin attribute.
    /// </summary>
    /// <value>
    /// The join.
    /// </value>
    public string Join { get; private set; }

    /// <summary>
    /// Gets or sets the property.
    /// </summary>
    /// <value>
    /// The property.
    /// </value>
    public string? Property { get; set; }

    /// <summary>
    /// Set this to <c>true</c> to show the property to whoever can read the row, without the read permission of its source.
    /// By default a joined field is as protected as its source: it needs the [ReadPermission] of the source property, or the
    /// [FieldReadPermission] of the source row, unless the property has a [ReadPermission] of its own.
    /// </summary>
    public bool IgnoreReadPermission { get; set; }
}
