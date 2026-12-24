using System.Text.Json;

namespace Serenity.JsonConverters;

/// <summary>
/// Deserializes and validates the criteria of a request whose fields are the columns of a table or a query, which can have
/// names that are not identifiers, e.g. <c>Unit Price</c>. The other checks are the ones of <see cref="SafeCriteriaValidator"/>.
/// </summary>
/// <remarks>
/// The names of the fields are not checked here, so use it only for a request whose handler looks each of them up in the
/// columns it knows, and writes its own SQL for them.
/// </remarks>
public class ColumnCriteriaJsonConverter : CriteriaJsonConverter
{
    private sealed class Validator : SafeCriteriaValidator
    {
        protected override bool IsValidFieldName(string name) => true;
    }

    /// <inheritdoc/>
    public override BaseCriteria? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = base.Read(ref reader, typeToConvert, options);
        new Validator().Validate(value);
        return value;
    }
}
