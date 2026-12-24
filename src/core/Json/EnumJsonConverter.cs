using System.Text.Json;

namespace Serenity.JsonConverters;

/// <summary>
/// Serializes enum values as numbers, and as names when they are the keys of a dictionary. Both numbers and names are
/// accepted when deserializing.
/// </summary>
public class EnumJsonConverter : JsonConverterFactory
{
    /// <summary>
    /// The default instance of the <see cref="EnumJsonConverter"/>.
    /// </summary>
    public static readonly EnumJsonConverter Instance = new();

    /// <inheritdoc/>
    public override bool CanConvert(Type typeToConvert) => typeToConvert.IsEnum;

    /// <inheritdoc/>
    public override JsonConverter CreateConverter(Type type, JsonSerializerOptions options) =>
        (JsonConverter)Activator.CreateInstance(
            typeof(EnumValueConverter<>).MakeGenericType([type]),
            BindingFlags.Instance | BindingFlags.Public, binder: null, args: [], culture: null);

    class EnumValueConverter<T> : JsonConverter<T> where T : struct
    {
        private static readonly bool isUInt64 = Enum.GetUnderlyingType(typeof(T)) == typeof(ulong);

        public override T Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        {
            switch (reader.TokenType)
            {
                case JsonTokenType.True:
                    return Parse("1");

                case JsonTokenType.False:
                    return Parse("0");

                case JsonTokenType.Number:
                    if (isUInt64 && reader.TryGetUInt64(out var unsigned))
                        return Parse(unsigned.ToString(CultureInfo.InvariantCulture));

                    if (reader.TryGetInt64(out var signed))
                        return Parse(signed.ToString(CultureInfo.InvariantCulture));

                    throw new JsonException($"The number is not a valid {typeof(T).Name} enum value!");

                case JsonTokenType.String:
                    return Parse(reader.GetString()!);

                default:
                    throw new JsonException($"Unexpected token when deserializing enum type {typeof(T).FullName}: " + reader.TokenType);
            }
        }

        public override T ReadAsPropertyName(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        {
            return Parse(reader.GetString()!);
        }

        /// <summary>
        /// Parses a number or a name. It is an exception of JSON when it isn't a value of the enum, so that a request with
        /// such a value is known to be an invalid one.
        /// </summary>
        private static T Parse(string text)
        {
            return Enum.TryParse<T>(text.Trim(), ignoreCase: true, out var value) && IsValid(value) ? value :
                throw new JsonException(string.Format("{0} is not a valid {1} enum value!", text, typeof(T).Name));
        }

        private static readonly bool isFlags = typeof(T).IsDefined(typeof(FlagsAttribute), inherit: false);

        // all the bits of the defined values, which any combination of the values of a flags enum is made of
        private static readonly ulong definedBits = isFlags ? Enum.GetValues(typeof(T)).Cast<T>().Aggregate(0UL, (bits, x) => bits | ToBits(x)) : 0;

        private static ulong ToBits(T value) => isUInt64 ?
            Convert.ToUInt64(value, CultureInfo.InvariantCulture) : unchecked((ulong)Convert.ToInt64(value, CultureInfo.InvariantCulture));

        /// <summary>
        /// A value is valid when it is defined, or when it is a combination of the defined values for an enum with the
        /// <see cref="FlagsAttribute"/>, e.g. a value that is the sum of two of them, which is not defined itself.
        /// </summary>
        private static bool IsValid(T value) =>
            Enum.IsDefined(typeof(T), value) || (isFlags && (ToBits(value) & ~definedBits) == 0);

        public override void Write(Utf8JsonWriter writer, T value, JsonSerializerOptions options)
        {
            if (isUInt64)
                writer.WriteNumberValue(ToBits(value));
            else
                writer.WriteNumberValue(Convert.ToInt64(value));
        }

        public override void WriteAsPropertyName(Utf8JsonWriter writer, T value, JsonSerializerOptions options)
        {
            writer.WritePropertyName(value.ToString()!);
        }
    }
}