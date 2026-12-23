using System.Collections;

namespace Serenity.Data;

/// <summary>
/// Field with a list value.
/// </summary>
/// <typeparam name="TItem">The type of the item.</typeparam>
/// <remarks>
/// Initializes a new instance of the <see cref="ListField{TItem}"/> class.
/// </remarks>
/// <param name="collection">The collection.</param>
/// <param name="name">The name.</param>
/// <param name="caption">The caption.</param>
/// <param name="size">The size.</param>
/// <param name="flags">The flags.</param>
/// <param name="getValue">The get value.</param>
/// <param name="setValue">The set value.</param>
[NotMapped]
public class ListField<TItem>(ICollection<Field> collection, string name, LocalText? caption = null, int size = 0, FieldFlags flags = FieldFlags.Default | FieldFlags.NotMapped,
    Func<IRow, List<TItem>?>? getValue = null, Action<IRow, List<TItem>?>? setValue = null) : CustomClassField<List<TItem>>(collection, name, caption, size, flags, getValue, setValue)
{

    /// <summary>
    /// Compares the values.
    /// </summary>
    /// <param name="value1">The value1.</param>
    /// <param name="value2">The value2.</param>
    /// <param name="comparer">The comparer.</param>
    /// <returns>A value indicating the relative order of the two values.</returns>
    protected override int CompareValues(List<TItem> value1, List<TItem> value2, IComparer? comparer)
    {
        comparer ??= Comparer;
        var itemComparer = comparer as IComparer<TItem> ?? Comparer<TItem>.Default;
        var hasOrder = comparer is IComparer<TItem> || typeof(IComparable<TItem>).IsAssignableFrom(typeof(TItem));
        var length = Math.Min(value1.Count, value2.Count);
        for (var i = 0; i < length; i++)
        {
            if (EqualityComparer<TItem>.Default.Equals(value1[i], value2[i]))
                continue;

            // there is no order for such items, they are just different
            if (!hasOrder && value1[i] is not (null or IComparable) && value2[i] is not (null or IComparable))
                return 1;

            var c = itemComparer.Compare(value1[i], value2[i]);
            if (c != 0)
                return c;
        }

        return value1.Count.CompareTo(value2.Count);
    }

    /// <summary>
    /// Clones the specified value.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <returns>A clone of the value.</returns>
    protected override List<TItem>? Clone(List<TItem>? value)
    {
        if (value is null)
            return null;

        var clone = new List<TItem>();
        foreach (var item in value)
            clone.Add(item);
        return clone;
    }
}
