using System.Text.Json;
using Serenity.JsonConverters;

namespace Serenity.Data;

public class RowJsonConverterTestsInvalidValues
{
    private static AllFieldsRow Read(string field, string value)
    {
        var options = new JsonSerializerOptions();
        options.Converters.Add(new RowJsonConverter());
        return JsonSerializer.Deserialize<AllFieldsRow>($$"""{"{{field}}":{{value}}}""", options);
    }

    [Theory]
    [InlineData("AInt32", "\"abc\"")]
    [InlineData("AInt32", "\"99999999999\"")]
    [InlineData("AInt32", "99999999999")]
    [InlineData("AInt16", "99999")]
    [InlineData("ADecimal", "\"x\"")]
    [InlineData("AGuid", "\"x\"")]
    [InlineData("ADateTime", "\"x\"")]
    [InlineData("ADateOnly", "\"x\"")]
    [InlineData("ADateTimeOffset", "\"x\"")]
    [InlineData("ATimeSpan", "\"x\"")]
    [InlineData("AEnum", "77")]
    [InlineData("ADouble", "1e999")]
    [InlineData("ADouble", "\"NaN\"")]
    [InlineData("ASingle", "1e300")]
    [InlineData("AByteArray", "\"*\"")]
    [InlineData("AInt32", "{}")]
    [InlineData("AString", "[1]")]
    [InlineData("ADecimal", "[]")]
    public void Invalid_Value_Throws_JsonException_With_The_Field_Name(string field, string value)
    {
        var exception = Assert.Throws<JsonException>(() => Read(field, value));
        Assert.Contains($"'{field}'", exception.Message);
        Assert.NotNull(exception.InnerException);
    }

    [Theory]
    [InlineData("AInt32", "\"abc\"")]
    [InlineData("AGuid", "\"x\"")]
    [InlineData("AEnum", "77")]
    [InlineData("ADouble", "\"NaN\"")]
    [InlineData("ADouble", "NaN")]
    [InlineData("ASingle", "\"Infinity\"")]
    [InlineData("AInt32", "{}")]
    [InlineData("AString", "[1]")]
    public void Newtonsoft_Invalid_Value_Throws_JsonSerializationException_With_The_Field_Name(string field, string value)
    {
        var exception = Assert.Throws<Newtonsoft.Json.JsonSerializationException>(() =>
            Newtonsoft.Json.JsonConvert.DeserializeObject<AllFieldsRow>($$"""{"{{field}}":{{value}}}""",
                new JsonRowConverter()));
        Assert.Contains($"'{field}'", exception.Message);
        Assert.NotNull(exception.InnerException);
    }

    [Theory]
    [InlineData("12345678901234567890123", "12345678901234567890123")]
    [InlineData("-12345678901234567890123", "-12345678901234567890123")]
    [InlineData("123", "123")]
    [InlineData("1.50", "1.5")]
    [InlineData("1e2", "100")]
    public void StringField_Keeps_The_Digits_Of_Large_Integers(string value, string expected)
    {
        Assert.Equal(expected, Read("AString", value).AString);
    }
}
