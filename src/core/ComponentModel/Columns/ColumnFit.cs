namespace Serenity.ComponentModel;

/// <summary>
/// Tells how a column takes part when the columns are fit to the width of a grid.
/// </summary>
/// <remarks>
/// It decides the turn of a column, while <see cref="WidthAttribute.MinRatio"/> and
/// <see cref="WidthAttribute.MaxRatio"/> decide how far it shrinks or grows.
/// </remarks>
public enum ColumnFit
{
    /// <summary>
    /// By the data type of the column: the ones that a cut value would make misleading, e.g. dates, numbers, check boxes
    /// and enums, are rigid, and the others are flexible. A flexible one whose width is set in code shrinks after the others.
    /// </summary>
    Auto = 0,

    /// <summary>
    /// The column shrinks and grows before the others, also when its width is set in code.
    /// </summary>
    Flexible = 1,

    /// <summary>
    /// The column does not shrink below what its values need, and grows only after the flexible ones can't grow more.
    /// </summary>
    Rigid = 2,

    /// <summary>
    /// Fitting never changes the width of the column. Unlike with <see cref="FixedWidthAttribute"/>, users can still
    /// resize it.
    /// </summary>
    Manual = 3
}
