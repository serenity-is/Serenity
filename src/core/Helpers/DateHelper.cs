namespace Serenity;

/// <summary>
/// Static class with common date utilities and constants.
/// </summary>
public static class DateHelper
{
    /// <summary>
    ///   ISO Date and Time Format (up to milliseconds).</summary>
    public static string ISODateTimeFormatUTC =
        "yyyy'-'MM'-'dd'T'HH':'mm':'ss'.'fff'Z'";

    /// <summary>
    ///   ISO Date and Time Format (up to milliseconds).</summary>
    public static string ISODateTimeFormatLocal =
        "yyyy'-'MM'-'dd'T'HH':'mm':'ss'.'fff";

    // a second can have one to seven digits after it, e.g. seven as .NET writes it
    private static readonly string[] _isoFractionFormats = [.. Enumerable.Range(1, 7).SelectMany(digits =>
        new[] { "", "K", "'Z'" }.Select(zone => "yyyy'-'MM'-'dd'T'HH':'mm':'ss'.'" + new string('f', digits) + zone))];

    private static readonly string[] _isoDateTimeFormats = [
       "yyyy'-'MM'-'dd",
       "yyyy'-'MM'-'dd'T'HH':'mm",
       "yyyy'-'MM'-'dd'T'HH':'mmK",
       "yyyy'-'MM'-'dd'T'HH':'mm'Z'",
       "yyyy'-'MM'-'dd'T'HH':'mm':'ss",
       "yyyy'-'MM'-'dd'T'HH':'mm':'ssK",
       "yyyy'-'MM'-'dd'T'HH':'mm':'ss'Z'",
       .. _isoFractionFormats
   ];

    /// <summary>
    ///   Tries to parse an ISO 8601 date-time string.</summary>
    /// <param name="value">
    ///   String to be parsed</param>
    /// <param name="date">
    ///   Parameter to return parsed date-time value in.</param>
    /// <returns>
    ///   True if string is a valid ISO8601 date-time string.</returns>
    public static bool TryParseISO8601DateTime(this string value, out DateTime date)
    {
        return DateTime.TryParseExact(value, _isoDateTimeFormats, CultureInfo.InvariantCulture,
            DateTimeStyles.None, out date);
    }

    /// <summary>
    ///   Returns one of "dmy", "ymd", "mdy" date element order depending on current culture.</summary>
    /// <returns>
    ///   Active date element order.</returns>
    public static DateElementOrder CurrentDateElementOrder => DateElementOrderFor(CultureInfo.CurrentCulture
                .DateTimeFormat.ShortDatePattern);

    /// <summary>
    /// Gets the date element order for the specified short date time format.
    /// </summary>
    /// <param name="shortDatePattern">The short date pattern.</param>
    /// <returns>Date element order.</returns>
    public static DateElementOrder DateElementOrderFor(string shortDatePattern)
    {
        int m = shortDatePattern.IndexOf('M');
        if (shortDatePattern.IndexOf('y') < m)
            return DateElementOrder.YearMonthDay;
        if (m < shortDatePattern.IndexOf('d'))
            return DateElementOrder.MonthDayYear;

        return DateElementOrder.DayMonthYear;
    }

    private static readonly string[] _dateOrderString = [
       "dmy",
       "mdy",
       "ymd"
   ];

    private static readonly string[] _defaultDateFormat = [
       "dd/MM/yyyy",
       "MM/dd/yyyy",
       "yyyy/MM/dd"
   ];

    private static readonly string[] _defaultDateTimeFormat = [
       "dd/MM/yyyy HH:mm:ss",
       "MM/dd/yyyy HH:mm:ss",
       "yyyy/MM/dd HH:mm:ss"
   ];

    /// <summary>
    ///   Gets date order string (one of "dmy", "ymd", "mdy") for a specified order.</summary>
    /// <param name="order">
    ///   Order</param>
    /// <returns>
    ///   Date order string</returns>
    public static string DateOrderString(DateElementOrder order)
    {
        return _dateOrderString[(int)order];
    }

    /// <summary>
    ///   Gets default date format for specified order.</summary>
    /// <param name="order">
    ///   Order</param>
    /// <returns>
    ///   One of "dd/MM/yyyy", "MM/dd/yyyy", "yyyy/MM/dd".</returns>
    public static string DefaultDateFormat(DateElementOrder order)
    {
        return _defaultDateFormat[(int)order];
    }

    /// <summary>
    ///   Gets default date time format for specified order.</summary>
    /// <param name="order">
    ///   Order</param>
    /// <returns>
    ///   One of "dd/MM/yyyy HH:mm:ss", "MM/dd/yyyy HH:mm:ss", "yyyy/MM/dd HH:mm:ss".</returns>       
    public static string DefaultDateTimeFormat(DateElementOrder order)
    {
        return _defaultDateTimeFormat[(int)order];
    }

    /// <summary>
    ///   Gets default date format for current culture.</summary>
    public static string CurrentDateFormat => _defaultDateFormat[(int)CurrentDateElementOrder];

    /// <summary>
    ///   Gets default date time format for current culture.</summary>
    public static string CurrentDateTimeFormat => _defaultDateTimeFormat[(int)CurrentDateElementOrder];
}