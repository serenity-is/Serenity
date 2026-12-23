using System.Text.Json;

namespace Serenity.Data;

/// <summary>
/// Field with a DateTime value.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="DateTimeField"/> class.
/// </remarks>
/// <param name="collection">The collection.</param>
/// <param name="name">The name.</param>
/// <param name="caption">The caption.</param>
/// <param name="size">The size.</param>
/// <param name="flags">The flags.</param>
/// <param name="getValue">The get value.</param>
/// <param name="setValue">The set value.</param>
public sealed class DateTimeField(ICollection<Field> collection, string name, LocalText? caption = null, int size = 0, FieldFlags flags = FieldFlags.Default,
    Func<IRow, DateTime?>? getValue = null, Action<IRow, DateTime?>? setValue = null) : GenericValueField<DateTime>(collection, FieldType.DateTime, name, caption, size, flags, getValue, setValue)
{

    /// <summary>
    /// Static factory for field, for backward compatibility, avoid using.
    /// </summary>
    /// <param name="collection">The collection.</param>
    /// <param name="name">The name.</param>
    /// <param name="caption">The caption.</param>
    /// <param name="size">The size.</param>
    /// <param name="flags">The flags.</param>
    /// <param name="getValue">The get value.</param>
    /// <param name="setValue">The set value.</param>
    /// <returns>A new DateTimeField instance.</returns>
    public static DateTimeField Factory(ICollection<Field> collection, string name, LocalText? caption, int size, FieldFlags flags,
        Func<IRow, DateTime?> getValue, Action<IRow, DateTime?> setValue)
    {
        return new DateTimeField(collection, name, caption, size, flags, getValue, setValue);
    }

    /// <summary>
    /// Converts the value.
    /// </summary>
    /// <param name="source">The source.</param>
    /// <param name="provider">The provider.</param>
    /// <returns>The converted value.</returns>
    public override object? ConvertValue(object? source, IFormatProvider provider)
    {
        if (source is Newtonsoft.Json.Linq.JValue jValue)
            source = jValue.Value;

        if (source == null)
            return null;
        else
        {
            if (source is DateTime dt)
                return dt;

            if (source is DateOnly dateOnly)
                return dateOnly.ToDateTime(TimeOnly.MinValue);

            if (source is DateTimeOffset dto)
                return dto.DateTime;

            return Convert.ChangeType(source, typeof(DateTime), provider);
        }
    }

    /// <summary>
    /// Gets field value from a data reader.
    /// </summary>
    /// <remarks>
    /// The value returned by the data reader is assumed to already be stored in the field's
    /// <see cref="DateTimeKind"/>; the kind is only labeled via <see cref="DateTime.SpecifyKind(DateTime, DateTimeKind)"/>,
    /// not converted.
    /// </remarks>
    /// <param name="reader">The reader.</param>
    /// <param name="index">The index.</param>
    /// <param name="row">The row.</param>
    /// <exception cref="ArgumentNullException">reader is null.</exception>
    public override void GetFromReader(IDataReader reader, int index, IRow row)
    {
        ArgumentNullException.ThrowIfNull(reader);

        if (reader.IsDBNull(index))
            _setValue(row, null);
        else
        {
            var value = reader.GetValue(index);
            DateTime datetime = value is DateTimeOffset dto ?
                dto.DateTime : (value is DateTime dt ? dt : (value is DateOnly dateOnly ?
                dateOnly.ToDateTime(TimeOnly.MinValue) : Convert.ToDateTime(value, CultureInfo.InvariantCulture)));
            if (DateTimeKind != System.DateTimeKind.Unspecified)
                datetime = DateTime.SpecifyKind(datetime, DateTimeKind);
            _setValue(row, datetime);
        }

        row.OnFieldSet(this);
    }

    private DateTimeKind? dateTimeKind;

    /// <summary>
    /// Gets or sets a value indicating whether the field is date only, e.g. no time part.
    /// </summary>
    /// <value>
    ///   <c>true</c> if date only; otherwise, <c>false</c>.
    /// </value>
    public bool DateOnly
    {
        get
        {
            return dateTimeKind == null;
        }
        set
        {
            if (value != (dateTimeKind == null))
                dateTimeKind = value ? null : DateTimeKind.Unspecified;
        }
    }

    /// <summary>
    /// Gets or sets the kind of the date time.
    /// Unspecified means no date/time conversions, Local means local time zone, Utc means UTC time zone
    /// </summary>
    /// <value>
    /// The kind of the date time.
    /// </value>
    public DateTimeKind DateTimeKind
    {
        get { return dateTimeKind ?? DateTimeKind.Unspecified; }
        set { dateTimeKind = value; }
    }

    /// <summary>
    /// Converts the value to the specified DateTimeKind.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <param name="dateTimeKind">Kind of the date time.</param>
    /// <returns>The converted value.</returns>
    public static DateTime ToDateTimeKind(DateTime value, DateTimeKind? dateTimeKind)
    {
        if (dateTimeKind == null || dateTimeKind == System.DateTimeKind.Unspecified)
            return value;

        if (dateTimeKind == DateTimeKind.Utc)
            return value.ToUniversalTime();
        else
            return value.ToLocalTime();
    }

    /// <summary>
    /// Converts the value to the specified DateTimeKind.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <param name="dateTimeKind">Kind of the date time.</param>
    /// <returns>The converted value.</returns>
    public static DateTime ToDateTimeKind(DateTimeOffset value, DateTimeKind? dateTimeKind)
    {
        if (dateTimeKind == null || dateTimeKind == System.DateTimeKind.Unspecified)
            return value.DateTime;

        if (dateTimeKind == DateTimeKind.Utc)
            return value.UtcDateTime;
        else
            return value.LocalDateTime;
    }

    /// <summary>
    /// Converts the value to this field's DateTimeKind.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <returns>The converted value.</returns>
    public DateTime ToDateTimeKind(DateTimeOffset value)
    {
        return ToDateTimeKind(value, dateTimeKind);
    }

    /// <summary>
    /// Converts the value to this field's DateTimeKind.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <returns>The converted value.</returns>
    public DateTime ToDateTimeKind(DateTime value)
    {
        return ToDateTimeKind(value, dateTimeKind);
    }

    /// <summary>
    /// Gets or sets the value of this field with the specified row.
    /// </summary>
    /// <param name="row">The row.</param>
    public new DateTime? this[IRow row]
    {
        get
        {
            row.OnFieldGet(this);
            return _getValue(row);
        }
        set
        {
            if (value != null)
                _setValue(row, ToDateTimeKind(value.Value));
            else
                _setValue(row, value);
            row.OnFieldSet(this);
        }
    }

    /// <summary>
    /// Sets the value of this field in specified row as object.
    /// </summary>
    /// <param name="row">The row.</param>
    /// <param name="value">The value.</param>
    public override void AsObject(IRow row, object? value)
    {
        if (value == null)
            _setValue(row, null);
        else if (value is DateTime dateTime)
            _setValue(row, ToDateTimeKind(dateTime));
        else
            throw new InvalidCastException(
                $"Invalid cast exception while trying to set the value of {Name} field on {row.GetType().Name} as object. " +
                $"Source type is {value.GetType().Name}. Use ConvertValue to convert the value to DateTime first.");

        row.OnFieldSet(this);
    }

    /// <summary>
    /// Serializes this field's value to JSON.
    /// </summary>
    /// <param name="writer">The writer.</param>
    /// <param name="row">The row.</param>
    /// <param name="serializer">The serializer.</param>
    public override void ValueToJson(Newtonsoft.Json.JsonWriter writer, IRow row, Newtonsoft.Json.JsonSerializer serializer)
    {
        var value = _getValue(row);
        if (value.HasValue)
        {
            var dt = value.Value;
            if (DateTimeKind == DateTimeKind.Local)
                dt = dt.ToUniversalTime();
            writer.WriteValue(dt.ToString(
                DateTimeKind == System.DateTimeKind.Unspecified ?
                    DateHelper.ISODateTimeFormatLocal :
                    DateHelper.ISODateTimeFormatUTC, CultureInfo.InvariantCulture));
        }
        else
            writer.WriteNull();
    }

    /// <summary>
    /// Deserializes this field's value from JSON.
    /// </summary>
    /// <param name="reader">The reader.</param>
    /// <param name="row">The row.</param>
    /// <param name="serializer">The serializer.</param>
    /// <exception cref="ArgumentNullException">reader is null.</exception>
    public override void ValueFromJson(Newtonsoft.Json.JsonReader reader, IRow row, Newtonsoft.Json.JsonSerializer serializer)
    {
        ArgumentNullException.ThrowIfNull(reader);

        switch (reader.TokenType)
        {
            case Newtonsoft.Json.JsonToken.Null:
            case Newtonsoft.Json.JsonToken.Undefined:
                _setValue(row, null);
                break;
            case Newtonsoft.Json.JsonToken.Date:
                var obj = reader.Value;
                DateTime value;
                if (obj is DateTime dt)
                    value = dt;
                else if (obj is DateTimeOffset dto)
                {
                    _setValue(row, ToDateTimeKind(dto));
                    break;
                }
                else
                    value = Convert.ToDateTime(obj, CultureInfo.InvariantCulture);

                _setValue(row, ToDateTimeKind(value));
                break;
            case Newtonsoft.Json.JsonToken.String:
                var s = ((string?)reader.Value).TrimToNull();
                if (s == null)
                    _setValue(row, null);
                else
                    _setValue(row, ToDateTimeKind(Convert.ToDateTime(s, CultureInfo.InvariantCulture)));
                break;
            default:
                throw JsonUnexpectedToken(reader);
        }

        row.OnFieldSet(this);
    }

    /// <inheritdoc/>
    public override void ValueFromJson(ref Utf8JsonReader reader, IRow row, JsonSerializerOptions options)
    {
        switch (reader.TokenType)
        {
            case JsonTokenType.Null:
                _setValue(row, null);
                break;
            case JsonTokenType.String:
                var s = reader.GetString();
                if (string.IsNullOrWhiteSpace(s))
                    _setValue(row, null);
                else if (reader.TryGetDateTimeOffset(out var dtofs))
                    _setValue(row, ToDateTimeKind(dtofs));
                else if (reader.TryGetDateTime(out var dt))
                    _setValue(row, ToDateTimeKind(dt));
                else
                    _setValue(row, ToDateTimeKind(Convert.ToDateTime(s.Trim(), CultureInfo.InvariantCulture)));
                break;
            default:
                throw UnexpectedJsonToken(ref reader);
        }

        row.OnFieldSet(this);
    }

    /// <inheritdoc/>
    public override void ValueToJson(Utf8JsonWriter writer, IRow row, JsonSerializerOptions options)
    {
        var value = _getValue(row);
        if (value == null)
            writer.WriteNullValue();
        else
        {
            var dt = value.Value;
            if (DateTimeKind == DateTimeKind.Local)
                dt = dt.ToUniversalTime();
            writer.WriteStringValue(dt.ToString(
                DateTimeKind == DateTimeKind.Unspecified ?
                    DateHelper.ISODateTimeFormatLocal :
                    DateHelper.ISODateTimeFormatUTC, CultureInfo.InvariantCulture));
        }
    }
}