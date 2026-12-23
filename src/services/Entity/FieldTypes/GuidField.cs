using System.Text.Json;

namespace Serenity.Data;

/// <summary>
/// Field with a Guid value.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="GuidField"/> class.
/// </remarks>
/// <param name="collection">The collection.</param>
/// <param name="name">The name.</param>
/// <param name="caption">The caption.</param>
/// <param name="size">The size.</param>
/// <param name="flags">The flags.</param>
/// <param name="getValue">The get value.</param>
/// <param name="setValue">The set value.</param>
public sealed class GuidField(ICollection<Field> collection, string name, LocalText? caption = null, int size = 0, FieldFlags flags = FieldFlags.Default,
    Func<IRow, Guid?>? getValue = null, Action<IRow, Guid?>? setValue = null) : GenericValueField<Guid>(collection, FieldType.Guid, name, caption, size, flags, getValue, setValue)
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
    /// <returns>A new GuidField instance.</returns>
    public static GuidField Factory(ICollection<Field> collection, string name, LocalText? caption, int size, FieldFlags flags,
        Func<IRow, Guid?> getValue, Action<IRow, Guid?> setValue)
    {
        return new GuidField(collection, name, caption, size, flags, getValue, setValue);
    }

    private bool IsOracle => Fields?.dialect?.ServerType == nameof(ServerType.Oracle);

    // it takes 16 bytes, so only a text can be that long
    private bool IsTextColumn => Size >= 32;

    /// <inheritdoc/>
    public override object? AsSqlValue(IRow row)
    {
        return ToSqlValue(AsObject(row));
    }

    /// <summary>
    /// Oracle would convert the bytes to another text without an error.
    /// </summary>
    internal override object? ToSqlValue(object? value)
    {
        return value is Guid guid && IsTextColumn && IsOracle ? guid.ToString() : value;
    }

    /// <summary>
    /// Gets field value from a data reader.
    /// </summary>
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
            // some drivers, e.g. the ones of Oracle and Firebird, can't get a Guid that is kept as text
            var isText = reader.GetFieldType(index) == typeof(string);
            if (isText && !IsTextColumn && IsOracle)
                throw new InvalidOperationException(
                    "The column is a text, please add [Size(36)] to the property, so that the value is saved in the same way.");

            _setValue(row, isText ? Guid.Parse(reader.GetString(index)) : reader.GetGuid(index));
        }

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
        writer.WriteValue(_getValue(row));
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
            case Newtonsoft.Json.JsonToken.String:
                var val = reader.Value as string;
                if (val == "" || val == null)
                    _setValue(row, null);
                else
                    _setValue(row, Guid.Parse(val));
                break;
            default:
                throw JsonUnexpectedToken(reader);
        }

        row.OnFieldSet(this);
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

        if (source is Guid guid)
            return guid;

        if (source is string str)
        {
            if (str == "")
                return null;

            return new Guid(str);
        }

        if (source is byte[] byteArray)
            return new Guid(byteArray);

        return Convert.ChangeType(source, typeof(Guid), provider);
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
                var v = reader.GetString().TrimToNull();
                if (v == null)
                    _setValue(row, null);
                else
                    _setValue(row, Guid.Parse(v));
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
            writer.WriteStringValue(value.Value.ToString("D", CultureInfo.InvariantCulture));
    }

}