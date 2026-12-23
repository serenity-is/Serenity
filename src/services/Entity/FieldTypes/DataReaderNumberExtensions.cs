using System.Data.Common;

namespace Serenity.Data;

internal static class DataReaderNumberExtensions
{
    /// <summary>
    /// Gets the value of a column. A number that has too many digits after the decimal point for a <see cref="decimal"/>,
    /// e.g. a division or an average in Oracle, whose driver can't get such a value, is rounded. One that is too large for
    /// it is returned as a double.
    /// </summary>
    /// <param name="reader">The data reader.</param>
    /// <param name="index">The column index.</param>
    public static object GetValueOrNumber(this IDataReader reader, int index)
    {
        try
        {
            return reader.GetValue(index);
        }
        catch (OverflowException)
        {
            return reader is DbDataReader dbReader && TryGetDecimal(dbReader, index, out var value) ?
                value : reader.GetDouble(index);
        }
    }

    // a double only has 15 digits, while the value of the driver has all of them
    private static bool TryGetDecimal(DbDataReader reader, int index, out decimal value)
    {
        value = 0;
        try
        {
            return decimal.TryParse(Convert.ToString(reader.GetProviderSpecificValue(index), CultureInfo.InvariantCulture),
                NumberStyles.Float, CultureInfo.InvariantCulture, out value);
        }
        catch (Exception ex) when (ex is OverflowException or NotSupportedException or InvalidCastException)
        {
            return false;
        }
    }
}
