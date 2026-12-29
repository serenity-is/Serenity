using System.Text.Json;

namespace Serenity.JsonConverters;

/// <summary>
///   Serialize/deserialize a row</summary>
public class RowJsonConverter : JsonConverter<IRow>
{
    /// <summary>
    /// Should serialize extension.
    /// Returns the local hook if any is set through
    /// <see cref="SetLocalShouldSerializeExtension"/>, otherwise the default hook.
    /// The local hook should be used for unit tests.
    /// </summary>
    public static Func<IRow, string, bool>? ShouldSerializeExtension
    {
        get => localShouldSerializeExtension.Value ?? defaultShouldSerializeExtension;
        set => defaultShouldSerializeExtension = value;
    }

    /// <summary>
    /// Should deserialize extension.
    /// Returns the local hook if any is set through
    /// <see cref="SetLocalShouldDeserializeExtension"/>, otherwise the default hook.
    /// The local hook should be used for unit tests.
    /// </summary>
    public static Func<IRow, string, bool>? ShouldDeserializeExtension
    {
        get => localShouldDeserializeExtension.Value ?? defaultShouldDeserializeExtension;
        set => defaultShouldDeserializeExtension = value;
    }

    /// <summary>
    /// Sets the local <see cref="ShouldSerializeExtension"/> hook for the current thread
    /// and async context. Useful for background tasks, async methods, and testing to
    /// set the hook locally without affecting other threads or tests.
    /// </summary>
    /// <param name="value">The hook. Can be null to use the default hook.</param>
    /// <returns>The old local hook, if any.</returns>
    public static Func<IRow, string, bool>? SetLocalShouldSerializeExtension(
        Func<IRow, string, bool>? value)
    {
        var old = localShouldSerializeExtension.Value;
        localShouldSerializeExtension.Value = value;
        return old;
    }

    /// <summary>
    /// Sets the local <see cref="ShouldDeserializeExtension"/> hook for the current thread
    /// and async context. Useful for background tasks, async methods, and testing to
    /// set the hook locally without affecting other threads or tests.
    /// </summary>
    /// <param name="value">The hook. Can be null to use the default hook.</param>
    /// <returns>The old local hook, if any.</returns>
    public static Func<IRow, string, bool>? SetLocalShouldDeserializeExtension(
        Func<IRow, string, bool>? value)
    {
        var old = localShouldDeserializeExtension.Value;
        localShouldDeserializeExtension.Value = value;
        return old;
    }

    private static Func<IRow, string, bool>? defaultShouldSerializeExtension;
    private static Func<IRow, string, bool>? defaultShouldDeserializeExtension;
    private static readonly AsyncLocal<Func<IRow, string, bool>?> localShouldSerializeExtension = new();
    private static readonly AsyncLocal<Func<IRow, string, bool>?> localShouldDeserializeExtension = new();

    /// <inheritdoc/>
    public override void Write(Utf8JsonWriter writer, IRow row, JsonSerializerOptions options)
    {
        if (row == null)
        {
            writer.WriteNullValue();
            return;
        }

        writer.WriteStartObject();

        if (row.TrackAssignments)
        {
            if (row.IsAnyFieldAssigned)
            {
                var fields = row.Fields;
                for (var i = 0; i < row.Fields.Count; i++)
                    if (row.IsAssigned(row.Fields[i]))
                    {
                        var f = fields[i];
                        if (!f.IsNull(row) || 
                            options.DefaultIgnoreCondition != JsonIgnoreCondition.WhenWritingNull)
                        {
                            writer.WritePropertyName(f.PublicName);
                            f.ValueToJson(writer, row, options);
                        }
                    }
            }
        }
        else
        {
            var fields = row.Fields;
            foreach (var f in fields)
                if (!f.IsNull(row) ||
                    options.DefaultIgnoreCondition != JsonIgnoreCondition.WhenWritingNull)
                {
                    writer.WritePropertyName(f.PublicName);
                    f.ValueToJson(writer, row, options);
                }
        }

        if (ShouldSerializeExtension != null)
        {
            foreach (string key in row.GetDictionaryDataKeys())
            {
                if (ShouldSerializeExtension(row, key))
                {
                    writer.WritePropertyName(key);
                    JsonSerializer.Serialize(writer, row.GetDictionaryData(key), options);
                }
            }
        }

        writer.WriteEndObject();
    }

    /// <inheritdoc/>
    public override IRow? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Null)
            return null;

        var row = (IRow)Activator.CreateInstance(typeToConvert)! ?? 
            throw new JsonException(string.Format("No row of type {0} could be created.", 
                typeToConvert.Name));

        row.TrackAssignments = true;

        if (!reader.Read())
            throw new JsonException("Unexpected end when deserializing object.");

        do
        {
            switch (reader.TokenType)
            {
                case JsonTokenType.PropertyName:
                    string fieldName = reader.GetString()!;

                    if (!reader.Read())
                        throw new JsonException("Unexpected end when deserializing object.");

                    var field = row.Fields.FindFieldByRequestName(fieldName);

                    bool deserializeAsExtension = field is null &&
                        ShouldDeserializeExtension is not null && ShouldDeserializeExtension(row, fieldName);

                    if (field is null && 
                        !deserializeAsExtension &&
                        options.UnmappedMemberHandling == JsonUnmappedMemberHandling.Disallow)
                            throw new JsonException(string.Format(
                                "Could not find field '{0}' on row of type '{1}'", fieldName, 
                                    typeToConvert.Name));

                    while (reader.TokenType == JsonTokenType.Comment)
                        reader.Read();

                    if (field is null)
                    {
                        if (deserializeAsExtension)
                        {
                            object? v = reader.TokenType switch
                            {
                                JsonTokenType.Null => null,
                                JsonTokenType.False => false,
                                JsonTokenType.True => true,
                                JsonTokenType.String => reader.GetString(),
                                JsonTokenType.Number => reader.TryGetInt64(out var l) ? (object)l : reader.GetDouble(),
                                JsonTokenType.StartArray => JsonSerializer.Deserialize<object[]>(ref reader, options),
                                JsonTokenType.StartObject => JsonSerializer.Deserialize<Dictionary<string, object?>>(ref reader, options),
                                _ => throw new JsonException("Unexpected error while deserializing field extension value!"),
                            };
                            row.SetDictionaryData(fieldName, v);
                        }
                        else
                            reader.Skip();
                    }
                    else
                    {
                        try
                        {
                            field.ValueFromJson(ref reader, row, options);
                        }
                        catch (Exception ex) when (IsInvalidValueException(ex))
                        {
                            throw new JsonException(GetInvalidValueMessage(field, typeToConvert), ex);
                        }
                    }

                    break;

                case JsonTokenType.EndObject:
                    return row;

                default:
                    throw new JsonException("Unexpected token when deserializing row: " + reader.TokenType);
            }
        }
        while (reader.Read());

        throw new JsonException("Unexpected end when deserializing object.");
    }

    /// <summary>
    /// Checks if the exception is one that the fields throw for a value that is not valid for their type.
    /// </summary>
    internal static bool IsInvalidValueException(Exception exception)
    {
        return exception is FormatException or OverflowException or InvalidCastException or ArgumentException ||
            exception.Source == Field.UnexpectedTokenSource ||
            // what the reader throws for a token of another type
            exception is InvalidOperationException { Source: "System.Text.Json.Rethrowable" };
    }

    internal static string GetInvalidValueMessage(Field field, Type rowType)
    {
        return string.Format("Invalid value for field '{0}' of row type '{1}'",
            field.PublicName, rowType.Name);
    }

    /// <inheritdoc/>
    public override bool CanConvert(Type objectType)
    {
        return typeof(IRow).IsAssignableFrom(objectType) && !objectType.IsInterface && !objectType.IsAbstract;
    }
}