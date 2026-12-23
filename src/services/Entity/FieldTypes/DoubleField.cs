using System.Text.Json;

namespace Serenity.Data;

/// <summary>
/// Field with a Double value.
/// </summary>
/// <remarks>
/// Initializes a new instance of the <see cref="DoubleField"/> class.
/// </remarks>
/// <param name="collection">The collection.</param>
/// <param name="name">The name.</param>
/// <param name="caption">The caption.</param>
/// <param name="size">The size.</param>
/// <param name="flags">The flags.</param>
/// <param name="getValue">The get value.</param>
/// <param name="setValue">The set value.</param>
public sealed class DoubleField(ICollection<Field> collection, string name, LocalText? caption = null, int size = 0, FieldFlags flags = FieldFlags.Default,
    Func<IRow, double?>? getValue = null, Action<IRow, double?>? setValue = null) : GenericValueField<double>(collection, FieldType.Double, name, caption, size, flags, getValue, setValue)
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
    /// <returns>A new DoubleField instance.</returns>
    public static DoubleField Factory(ICollection<Field> collection, string name, LocalText? caption, int size, FieldFlags flags,
        Func<IRow, double?> getValue, Action<IRow, double?> setValue)
    {
        return new DoubleField(collection, name, caption, size, flags, getValue, setValue);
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

        var value = reader.GetValueOrNumber(index);
        if (value is DBNull)
            _setValue(row, null);
        else if (value is double d)
            _setValue(row, d);
        else
            _setValue(row, Convert.ToDouble(value, CultureInfo.InvariantCulture));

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
            case Newtonsoft.Json.JsonToken.Integer:
            case Newtonsoft.Json.JsonToken.Float:
            case Newtonsoft.Json.JsonToken.Boolean:
                _setValue(row, CheckFinite(Convert.ToDouble(reader.Value, CultureInfo.InvariantCulture)));
                break;
            case Newtonsoft.Json.JsonToken.String:
                var s = ((string?)reader.Value).TrimToNull();
                if (s == null)
                    _setValue(row, null);
                else
                    _setValue(row, CheckFinite(Convert.ToDouble(s, CultureInfo.InvariantCulture)));
                break;
            default:
                throw JsonUnexpectedToken(reader);
        }

        row.OnFieldSet(this);
    }

    /// <inheritdoc/>
    public override void ValueFromJson(ref Utf8JsonReader reader, IRow row, JsonSerializerOptions options)
    {
        double v;

        switch (reader.TokenType)
        {
            case JsonTokenType.Null:
                _setValue(row, null);
                break;
            case JsonTokenType.True:
            case JsonTokenType.False:
            case JsonTokenType.Number:
                if (reader.TokenType == JsonTokenType.Number)
                    v = CheckFinite(reader.GetDouble());
                else
                    v = reader.TokenType == JsonTokenType.True ? 1L : 0L;
                _setValue(row, v);
                break;
            case JsonTokenType.String:
                string? s = reader.GetString().TrimToNull();
                if (s == null)
                    _setValue(row, null);
                else
                    _setValue(row, CheckFinite(Convert.ToDouble(s, CultureInfo.InvariantCulture)));
                break;
            default:
                throw UnexpectedJsonToken(ref reader);
        }

        row.OnFieldSet(this);
    }

    // such a value can't be written as JSON again
    private static double CheckFinite(double value)
    {
        return double.IsFinite(value) ? value :
            throw new OverflowException("Value was either too large or too small for a Double.");
    }

    /// <inheritdoc/>
    public override void ValueToJson(Utf8JsonWriter writer, IRow row, JsonSerializerOptions options)
    {
        var value = _getValue(row);
        if (value == null)
            writer.WriteNullValue();
        else
            // System.Text.Json throws for NaN/Infinity by default (Utf8JsonWriter.WriteNumberValue).
            // We intentionally follow that behavior instead of substituting a string or null.
            writer.WriteNumberValue(value.Value);
    }

}
