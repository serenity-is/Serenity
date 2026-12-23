namespace Serenity.Data;

internal static class DataReaderNumberExtensions
{
    /// <summary>
    /// Gets the value of a column, or its value as a double if it is a number that has too many digits for a
    /// <see cref="decimal"/>, e.g. a division or an average in Oracle, whose driver can't get such a value.
    /// </summary>
    /// <param name="reader">The data reader.</param>
    /// <param name="index">The column index.</param>
    public static object GetValueOrDouble(this IDataReader reader, int index)
    {
        try
        {
            return reader.GetValue(index);
        }
        catch (OverflowException)
        {
            return reader.GetDouble(index);
        }
    }
}
