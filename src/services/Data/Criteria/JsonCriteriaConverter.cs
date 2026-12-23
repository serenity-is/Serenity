using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System.Collections;
using JsonConverter = Newtonsoft.Json.JsonConverter;

namespace Serenity.Data;

/// <summary>
/// Serializes and deserializes a <see cref="BaseCriteria"/> object.
/// </summary>
public class JsonCriteriaConverter : JsonConverter
{
    static JsonCriteriaConverter()
    {
        KeyToOperator = new Dictionary<string, CriteriaOperator>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < OperatorToKey.Length; i++)
            KeyToOperator[OperatorToKey[i]] = (CriteriaOperator)i;
    }

    /// <summary>
    /// Writes the JSON representation of the object.
    /// </summary>
    /// <param name="writer">The <see cref="JsonWriter"/> to write to.</param>
    /// <param name="value">The value.</param>
    /// <param name="serializer">The calling serializer.</param>
    public override void WriteJson(JsonWriter writer, object? value, JsonSerializer serializer)
    {
        ToJson(writer, (BaseCriteria?)value, serializer);
    }

    private static void ToJson(JsonWriter writer, BaseCriteria? criteria, JsonSerializer serializer)
    {
        if (criteria is null)
        {
            writer.WriteNull();
            return;
        }

        if (criteria.IsEmpty)
        {
            // Empty criteria is [] (JSON null stays C# null), so the two stay distinct.
            writer.WriteStartArray();
            writer.WriteEndArray();
            return;
        }

        if (criteria is ValueCriteria valueCriteria)
        {
            // the original strings, as a string that looks like a date is read as a date
            var value = valueCriteria.RawValue;
            if (value != null && value is IEnumerable && value is not string)
            {
                // make sure that first value in array won't be recognized as a operator
                // while deserializing (e.g. if values are [">", "a", "b"], serialize them
                // as [[">", "a", "b"]] so that the first > won't be recognized as GE operator.
                writer.WriteStartArray();
                serializer.Serialize(writer, value);
                writer.WriteEndArray();
                return;
            }

            serializer.Serialize(writer, value);
            return;
        }

        if (criteria is ParamCriteria prm)
        {
            writer.WriteStartArray();
            serializer.Serialize(writer, prm.Name);
            writer.WriteEndArray();
            return;
        }

        if (criteria is Criteria crit)
        {
            writer.WriteStartArray();
            serializer.Serialize(writer, crit.Expression);
            writer.WriteEndArray();
            return;
        }

        if (criteria is UnaryCriteria unary)
        {
            writer.WriteStartArray();
            writer.WriteValue(OperatorToKey[(int)unary.Operator]);
            ToJson(writer, unary.Operand, serializer);
            writer.WriteEndArray();
            return;
        }

        if (criteria is BinaryCriteria binary)
        {
            writer.WriteStartArray();
            ToJson(writer, binary.LeftOperand, serializer);
            writer.WriteValue(OperatorToKey[(int)binary.Operator]);
            ToJson(writer, binary.RightOperand, serializer);
            // The flag is only ever set when the mask needs it (see the
            // BinaryCriteria constructor), so older 3-element readers keep
            // working otherwise.
            if (binary.LikeEscapeChar is char escapeChar)
                writer.WriteValue(escapeChar.ToString());
            writer.WriteEndArray();
            return;
        }

        if (criteria is FunctionCallCriteria functionCall)
        {
            var functionName = functionCall.GetFunctionName(SqlSettings.DefaultDialect);
            writer.WriteStartArray();
            writer.WriteValue("function");
            writer.WriteStartArray();
            writer.WriteValue(functionName);
            foreach (var argument in functionCall.Arguments)
                ToJson(writer, argument, serializer);
            writer.WriteEndArray();
            writer.WriteEndArray();
            return;
        }

        throw new JsonSerializationException(string.Format("Can't serialize criteria of type {0}", criteria.GetType().FullName));
    }

    /// <summary>
    /// Reads the JSON representation of the object.
    /// </summary>
    /// <param name="reader">The <see cref="JsonReader"/> to read from.</param>
    /// <param name="objectType">The type of the object.</param>
    /// <param name="existingValue">The existing value of the object being read.</param>
    /// <param name="serializer">The calling serializer.</param>
    /// <returns>The object value.</returns>
    public override object? ReadJson(JsonReader reader, Type objectType, object? existingValue, JsonSerializer serializer)
    {
        if (reader.TokenType == JsonToken.Null ||
            reader.TokenType == JsonToken.Undefined)
            return null;

        if (reader.TokenType is JsonToken.String or JsonToken.Integer or
            JsonToken.Float or JsonToken.Boolean or JsonToken.Bytes or
            JsonToken.Date)
        {
            // Write emits scalar ValueCriteria as bare scalars (e.g. "test", 5),
            // so accept them back as ValueCriteria for round-trip symmetry.
            var token = serializer.Deserialize<JToken>(reader);
            if (token is null || token.Type == JTokenType.Null || token.Type == JTokenType.Undefined)
                return null;
            if (token is JValue scalar)
                return new ValueCriteria(scalar.Value);
            throw new JsonSerializationException(string.Format("Can't deserialize {0} as Criteria", token.ToString()));
        }

        return Parse(LoadArray(reader), allowEmpty: true);
    }

    /// <summary>
    /// A string that the reader takes for a date, with its text.
    /// </summary>
    private sealed class DateValue(object date, string text) : JValue(date)
    {
        public string Text { get; } = text;
    }

    /// <summary>
    /// Loads the array with the dates that the settings of the reader give, but keeps their texts, as they
    /// may be compared with a text column.
    /// </summary>
    private static JArray LoadArray(JsonReader reader)
    {
        var dateParseHandling = reader.DateParseHandling;
        JArray array;
        reader.DateParseHandling = DateParseHandling.None;
        try
        {
            array = JArray.Load(reader);
        }
        finally
        {
            reader.DateParseHandling = dateParseHandling;
        }

        if (dateParseHandling == DateParseHandling.None)
            return array;

        ReplaceDates(array, reader, dateParseHandling);
        return array;
    }

    private static void ReplaceDates(JArray array, JsonReader reader, DateParseHandling dateParseHandling)
    {
        for (var i = 0; i < array.Count; i++)
        {
            if (array[i] is JArray child)
            {
                ReplaceDates(child, reader, dateParseHandling);
                continue;
            }

            if (array[i] is not JValue { Value: string text } || text.Length == 0 ||
                (!char.IsDigit(text[0]) && text[0] != '/' && string.IsNullOrEmpty(reader.DateFormatString)))
                continue;

            using var dateReader = new JsonTextReader(new System.IO.StringReader(JsonConvert.ToString(text)))
            {
                DateParseHandling = dateParseHandling,
                DateTimeZoneHandling = reader.DateTimeZoneHandling,
                DateFormatString = reader.DateFormatString,
                Culture = reader.Culture
            };

            if (dateReader.Read() && dateReader.TokenType == JsonToken.Date)
                array[i] = new DateValue(dateReader.Value!, text);
        }
    }

    private BaseCriteria ParseValue(JToken value)
    {
        if (value is JValue jvalue)
        {
            if (jvalue.Type == JTokenType.Null || jvalue.Type == JTokenType.Undefined)
                return new ValueCriteria(null);
            return new ValueCriteria(jvalue.Value) { RawValue = (jvalue as DateValue)?.Text };
        }

        if (value is JArray array)
            return Parse(array, allowEmpty: false);

        throw new JsonSerializationException(string.Format("Can't deserialize {0} as Criteria value", value.ToString()));
    }

    private BaseCriteria Parse(JArray? array, bool allowEmpty)
    {
        if (array == null || array.Count == 0)
        {
            if (allowEmpty)
                return Criteria.Empty;
            throw new JsonSerializationException("Can't deserialize empty array as nested Criteria");
        }

        if (array.Count == 1)
        {
            if (array[0] is JArray jArray)
            {
                var list = new List<object?>();
                foreach (var item in jArray)
                {
                    if (item is null || item.Type == JTokenType.Null || item.Type == JTokenType.Undefined)
                    {
                        list.Add(null);
                        continue;
                    }

                    if (item is not JValue)
                        throw new JsonSerializationException(string.Format("Can't deserialize {0} as Criteria value", item.ToString()));

                    list.Add(((JValue)item).Value);
                }

                return new ValueCriteria(list.ToArray())
                {
                    RawValue = jArray.Any(x => x is DateValue) ?
                        jArray.Select((x, i) => x is DateValue date ? date.Text : list[i]).ToArray() : null
                };
            }

            if (array[0] is not JValue jValue || jValue.Value is not string)
                throw new JsonSerializationException(string.Format("Couldn't deserialize string criteria: {0}", array.ToString()));

            var value = (string?)((JValue)array[0]).Value ??
                throw new JsonSerializationException(string.Format("Null Criteria expression: {0}", array.ToString()));
            if (value.StartsWith('@'))
                return new ParamCriteria(value);

            return new Criteria(value);
        }

        if (array.Count == 2)
        {
            if (array[0] is not JValue jValue || jValue.Value is not string opStr)
                throw new JsonSerializationException(string.Format("Couldn't deserialize unary criteria: {0}", array.ToString()));

            if (string.Equals(opStr, "function", StringComparison.OrdinalIgnoreCase))
            {
                if (array[1] is not JArray functionParts)
                    throw new JsonSerializationException("Function criteria payload must be an array.");

                if (functionParts.Count == 0 || functionParts[0] is not JValue nameToken ||
                    nameToken.Value is not string functionName || string.IsNullOrWhiteSpace(functionName))
                    throw new JsonSerializationException($"Invalid function criteria name: {array}");

                return FunctionCallCriteriaFactory.Create(functionName,
                    [.. functionParts.Skip(1).Select(ParseValue)]) ??
                    throw new JsonSerializationException($"Function '{functionName}' isn't supported in criteria JSON.");
            }

            if (!KeyToOperator.TryGetValue(opStr, out CriteriaOperator op))
                throw new JsonSerializationException(string.Format("Unknown Criteria operator: {0}", opStr));

            if (op < CriteriaOperator.Paren || op > CriteriaOperator.Exists)
                throw new JsonSerializationException(string.Format("Invalid Unary Criteria format: {0}", array.ToString()));

            return new UnaryCriteria(op, ParseValue(array[1]));
        }

        if (array.Count == 3)
        {
            if (array[1] is not JValue jValue || jValue.Value is not string)
                throw new JsonSerializationException(string.Format("Couldn't deserialize unary criteria: {0}", array.ToString()));

            var opStr = (string)((JValue)array[1]).Value!;

            if (!KeyToOperator.TryGetValue(opStr, out CriteriaOperator op))
                throw new JsonSerializationException(string.Format("Unknown Criteria operator: {0}", opStr));

            if (op < CriteriaOperator.AND || op > CriteriaOperator.NotLike)
                throw new JsonSerializationException(string.Format("Invalid Criteria format: {0}", array.ToString()));

            return new BinaryCriteria(ParseValue(array[0]), op, ParseValue(array[2]));
        }

        if (array.Count == 4)
        {
            if (array[1] is not JValue opValue || opValue.Value is not string)
                throw new JsonSerializationException(string.Format("Couldn't deserialize binary criteria: {0}", array.ToString()));

            var opStr = (string)opValue.Value!;

            if (!KeyToOperator.TryGetValue(opStr, out CriteriaOperator op))
                throw new JsonSerializationException(string.Format("Unknown Criteria operator: {0}", opStr));

            if (op != CriteriaOperator.Like && op != CriteriaOperator.NotLike)
                throw new JsonSerializationException(string.Format("Invalid Criteria format: {0}", array.ToString()));

            if (array[3] is not JValue escapeValue || escapeValue.Value is not string escapeStr ||
                escapeStr.Length != 1)
                throw new JsonSerializationException(string.Format("Invalid Criteria escape character: {0}", array.ToString()));

            try
            {
                return new BinaryCriteria(ParseValue(array[0]), op, ParseValue(array[2]), escapeStr[0]);
            }
            catch (ArgumentException ex)
            {
                throw new JsonSerializationException(string.Format("Invalid Criteria escape character: {0}", array.ToString()), ex);
            }
        }

        throw new JsonSerializationException(string.Format("Can't deserialize {0} as Criteria item", array[0].ToString()));
    }

    /// <summary>
    ///   Determines whether this instance can convert the specified object type.</summary>
    /// <param name="objectType">
    ///   Type of the object.</param>
    /// <returns>
    ///   True if this instance can convert the specified object type; otherwise, false.</returns>
    public override bool CanConvert(Type objectType)
    {
        return typeof(BaseCriteria).IsAssignableFrom(objectType);
    }

    /// <summary>
    ///   Gets a value indicating whether this <see cref="JsonConverter"/> can read JSON.</summary>
    /// <value>
    ///   True if this <see cref="JsonConverter"/> can write JSON; otherwise, false.</value>
    public override bool CanRead => true;

    /// <summary>
    ///   Gets a value indicating whether this <see cref="JsonConverter"/> can write JSON.</summary>
    /// <value>
    ///   True if this <see cref="JsonConverter"/> can write JSON; otherwise, false.</value>
    public override bool CanWrite => true;

    private static readonly string[] OperatorToKey =
    [
        "()", // Paren
        "not", // Not
        "is null", // IsNull
        "is not null", // IsNotNull
        "exists", // Exists
        "and", // AND
        "or", // |
        "xor", // XOR
        "=", // EQ
        "!=", // NE
        ">", // GT
        ">=", // GE
        "<", // LT
        "<=", // LE
        "in", // IN
        "not in", // NOT IN
        "like", // LIKE
        "not like" // NOT LIKE
    ];

    private static readonly Dictionary<string, CriteriaOperator> KeyToOperator;
}
