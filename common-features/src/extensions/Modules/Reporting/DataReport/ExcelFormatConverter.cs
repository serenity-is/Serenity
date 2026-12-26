using System.Text.RegularExpressions;

namespace Serenity.Reporting;

/// <summary>
/// Converts the .NET formats of numbers and dates, e.g. the ones of <see cref="DisplayFormatAttribute"/>, to the ones of Excel.
/// </summary>
public static partial class ExcelFormatConverter
{
    /// <summary>
    /// Converts a format. The standard formats, e.g. <c>n2</c> or <c>D</c>, are the ones of the current culture. The custom
    /// ones are mostly the same in Excel, so only what is different in them is converted.
    /// </summary>
    /// <param name="format">The format.</param>
    /// <param name="dataType">The type of the values. A standard format without it is left as it is.</param>
    /// <returns>The format of Excel, or null for the one that Excel chooses.</returns>
    public static string? Convert(string? format, Type? dataType)
    {
        if (string.IsNullOrEmpty(format) || dataType is null)
            return format;

        var type = Nullable.GetUnderlyingType(dataType) ?? dataType;
        if (type == typeof(DateTime) || type == typeof(DateTimeOffset) || type == typeof(DateOnly) || type == typeof(TimeOnly))
            return ConvertDate(format);

        // the letters of a duration are not the ones of a date, and only the fractions of its seconds are different
        if (type == typeof(TimeSpan))
            return format.Replace('f', '0');

        return IsNumber(type) && StandardNumberFormat().Match(format) is { Success: true } match ?
            ConvertNumber(char.ToUpperInvariant(match.Groups[1].Value[0]), match.Groups[2].Value) : format;
    }

    private static bool IsNumber(Type type) => !type.IsEnum && Type.GetTypeCode(type) is >= TypeCode.SByte and <= TypeCode.Decimal;

    [GeneratedRegex("^([A-Za-z])([0-9]{0,2})$", RegexOptions.CultureInvariant)]
    private static partial Regex StandardNumberFormat();

    private static string? ConvertNumber(char specifier, string precision)
    {
        var info = System.Globalization.NumberFormatInfo.CurrentInfo;
        // a number in Excel can have 30 decimals at most
        int Digits(int defaultValue) => precision.Length == 0 ? defaultValue :
            Math.Min(int.Parse(precision, CultureInfo.InvariantCulture), 30);
        static string Decimals(int digits) => digits == 0 ? "" : "." + new string('0', digits);

        switch (specifier)
        {
            case 'N':
                return "#,##0" + Decimals(Digits(info.NumberDecimalDigits));
            case 'F':
                return "0" + Decimals(Digits(info.NumberDecimalDigits));
            case 'P':
                return "#,##0" + Decimals(Digits(info.PercentDecimalDigits)) + "%";
            case 'E':
                return "0" + Decimals(Digits(6)) + "E+000";
            case 'D':
                return new string('0', Math.Max(1, Digits(1)));
            case 'C':
                var number = "#,##0" + Decimals(Digits(info.CurrencyDecimalDigits));
                var symbol = "\"" + info.CurrencySymbol.Replace("\"", "", StringComparison.Ordinal) + "\"";
                return info.CurrencyPositivePattern switch
                {
                    0 => symbol + number,
                    1 => number + symbol,
                    2 => symbol + " " + number,
                    _ => number + " " + symbol
                };
            default:
                return null;
        }
    }

    private static string ConvertDate(string format)
    {
        var info = System.Globalization.DateTimeFormatInfo.CurrentInfo;
        var pattern = format switch
        {
            "d" => DateHelper.CurrentDateFormat,
            "D" => info.LongDatePattern,
            "t" => info.ShortTimePattern,
            "T" => info.LongTimePattern,
            "f" => info.LongDatePattern + " " + info.ShortTimePattern,
            "F" => info.FullDateTimePattern,
            "g" => DateHelper.CurrentDateTimeFormat.Replace(":ss", "", StringComparison.Ordinal),
            "G" => DateHelper.CurrentDateTimeFormat,
            "M" or "m" => info.MonthDayPattern,
            "Y" or "y" => info.YearMonthPattern,
            "s" => "yyyy-MM-ddTHH:mm:ss",
            "u" => "yyyy-MM-dd HH:mm:ssZ",
            "O" or "o" => "yyyy-MM-ddTHH:mm:ss.fff",
            _ => format
        };

        var sb = new StringBuilder(pattern.Length + 8);
        for (var i = 0; i < pattern.Length; i++)
        {
            var c = pattern[i];
            if (c is '\'' or '"')
            {
                var end = pattern.IndexOf(c, i + 1);
                if (end < 0)
                    end = pattern.Length;
                if (end > i + 1)
                    sb.Append('"').Append(pattern.AsSpan(i + 1, end - i - 1)).Append('"');
                i = end;
            }
            else if (c == '\\')
            {
                // the character after it is shown as it is in both
                if (i + 1 < pattern.Length)
                    sb.Append(c).Append(pattern[++i]);
            }
            else if (c == '[')
            {
                // a section of Excel, e.g. a locale or a color
                var end = pattern.IndexOf(']', i);
                if (end < 0)
                    end = pattern.Length - 1;
                sb.Append(pattern.AsSpan(i, end - i + 1));
                i = end;
            }
            else if (c == 't')
            {
                while (i + 1 < pattern.Length && pattern[i + 1] == 't')
                    i++;
                sb.Append("AM/PM");
            }
            else if (c is 'f' or 'F')
                sb.Append('0');
            else if (c is 'T' or 'Z')
                sb.Append('"').Append(c).Append('"');
            else if (c != '%')
                sb.Append(c);
        }

        return sb.ToString();
    }
}
