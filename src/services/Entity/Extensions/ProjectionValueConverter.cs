namespace Serenity.Data;

/// <summary>
/// Converts the value of a column to the type of the member that it is projected to.
/// </summary>
internal static class ProjectionValueConverter
{
    /// <summary>
    /// Converts the value. It doesn't change the value silently, e.g. 1.5 can't be converted to an integer.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <param name="targetType">The type of the member, which can be a nullable type.</param>
    /// <exception cref="InvalidCastException">The value can't be converted to the target type.</exception>
    public static object Convert(object value, Type targetType)
    {
        targetType = Nullable.GetUnderlyingType(targetType) ?? targetType;
        if (targetType.IsInstanceOfType(value))
            return value;

        if (targetType.IsEnum)
            return Enum.ToObject(targetType, Convert(value, Enum.GetUnderlyingType(targetType)));

        var culture = CultureInfo.InvariantCulture;
        object? converted = null;
        if (targetType == typeof(Guid))
            converted = value switch
            {
                string s => Guid.Parse(s),
                byte[] bytes => new Guid(bytes),
                _ => null
            };
        else if (targetType == typeof(DateTime))
            converted = value switch
            {
                DateOnly date => date.ToDateTime(TimeOnly.MinValue),
                DateTimeOffset offset => offset.DateTime,
                _ => null
            };
        else if (targetType == typeof(DateOnly))
            converted = value switch
            {
                DateTime dateTime => DateOnly.FromDateTime(dateTime),
                DateTimeOffset offset => DateOnly.FromDateTime(offset.DateTime),
                string s => DateOnly.FromDateTime(DateTime.Parse(s, culture)),
                _ => null
            };
        else if (targetType == typeof(DateTimeOffset))
            converted = value switch
            {
                DateTime dateTime => new DateTimeOffset(dateTime),
                string s => DateTimeOffset.Parse(s, culture),
                _ => null
            };
        else if (targetType == typeof(TimeSpan))
            converted = value switch
            {
                TimeOnly time => time.ToTimeSpan(),
                DateTime dateTime => dateTime.TimeOfDay,
                string s => TimeSpan.Parse(s, culture),
                _ => null
            };
        else if (targetType == typeof(TimeOnly))
            converted = value switch
            {
                TimeSpan time => TimeOnly.FromTimeSpan(time),
                DateTime dateTime => TimeOnly.FromDateTime(dateTime),
                string s => TimeOnly.Parse(s, culture),
                _ => null
            };

        if (converted is not null)
            return converted;

        if (IsInteger(targetType) && HasFraction(value))
            throw new InvalidCastException(string.Format(culture,
                "The value {0} has a fraction, so it can't be converted to {1}.", value, targetType.Name));

        return System.Convert.ChangeType(value, targetType, culture);
    }

    private static bool IsInteger(Type type)
    {
        return Type.GetTypeCode(type) is >= TypeCode.SByte and <= TypeCode.UInt64;
    }

    private static bool HasFraction(object value)
    {
        return value switch
        {
            decimal d => d != decimal.Truncate(d),
            double d => d != Math.Truncate(d),
            float f => f != MathF.Truncate(f),
            _ => false
        };
    }
}
