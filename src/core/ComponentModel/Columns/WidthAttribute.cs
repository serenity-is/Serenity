namespace Serenity.ComponentModel;

/// <summary>
/// Sets column width
/// </summary>
/// <seealso cref="Attribute" />
/// <remarks>
/// Initializes a new instance of the <see cref="WidthAttribute"/> class.
/// </remarks>
/// <param name="value">The value.</param>
public class WidthAttribute(int value) : Attribute
{

    /// <summary>
    /// Gets the column width.
    /// </summary>
    /// <value>
    /// The column width.
    /// </value>
    public int Value { get; private set; } = value;

    /// <summary>
    /// Gets or sets the minimum width.
    /// </summary>
    /// <value>
    /// The minimum width.
    /// </value>
    public int Min { get; set; }

    /// <summary>
    /// Gets or sets the maximum width.
    /// </summary>
    /// <value>
    /// The maximum width.
    /// </value>
    public int Max { get; set; }

    /// <summary>
    /// Gets or sets how the column takes part when the columns are fit to the width of the grid. The default is
    /// <see cref="ColumnFit.Auto"/>, by its data type. To set it without a width, use 0 as the width, which keeps the
    /// default width for the data type.
    /// </summary>
    public ColumnFit Fit { get; set; }

    /// <summary>
    /// Gets or sets the ratio of its width that the column shrinks to at most while the columns are fit to the width of
    /// the grid, e.g. 0.6 for 60%, or 1 to never shrink. It is the ratio of the width that is set here, also when the
    /// column is auto sized, or of its current width when the width here is 0. It replaces the limit of the grid for this column, and the
    /// default of 0 leaves it. Users can still make the column narrower. If <see cref="Min"/> is also set, the larger
    /// one is used.
    /// </summary>
    public double MinRatio { get; set; }

    /// <summary>
    /// Gets or sets the ratio of its width that the column grows to at most while the columns are fit to the width of
    /// the grid, e.g. 2 for twice its width, or 1 to never grow. It is the ratio of the width that is set here, also when
    /// the column is auto sized, or of its current width when the width here is 0. It replaces the limit of the grid for this column, and
    /// the default of 0 leaves it. Users can still make the column wider. If <see cref="Max"/> is also set, the smaller
    /// one is used.
    /// </summary>
    public double MaxRatio { get; set; }
}