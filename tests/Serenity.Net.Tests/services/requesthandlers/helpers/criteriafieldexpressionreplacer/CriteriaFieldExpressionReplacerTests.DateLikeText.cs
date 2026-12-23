using Newtonsoft.Json;
using System.Collections;

namespace Serenity.Data;

public partial class CriteriaFieldExpressionReplacerTests
{
    private static BaseCriteria Parse(string json, bool newtonsoft)
    {
        if (!newtonsoft)
            return JSON.Parse<BaseCriteria>(json)!;

        var settings = new JsonSerializerSettings();
        settings.Converters.Add(new JsonCriteriaConverter());
        return JsonConvert.DeserializeObject<BaseCriteria>(json, settings)!;
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_Text_That_Looks_Like_A_Date_Stays_A_Text_For_A_StringField(bool newtonsoft)
    {
        const string text = "2025-01-02T00:00:00";
        var criteria = Parse($"""[["Name"],"=","{text}"]""", newtonsoft);
        var source = Assert.IsType<ValueCriteria>(((BinaryCriteria)criteria).RightOperand);
        Assert.Equal(new DateTime(2025, 1, 2), source.Value);
        Assert.Equal(text, source.RawValue);

        var binary = Assert.IsType<BinaryCriteria>(CreateValueReplacer().Process(criteria));
        Assert.Equal(text, Assert.IsType<ValueCriteria>(binary.RightOperand).Value);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void The_Texts_In_A_List_Stay_Texts_For_A_StringField(bool newtonsoft)
    {
        const string text = "2025-01-02T00:00:00";
        var criteria = Parse($"""[["Name"],"in",[["{text}","abc",null]]]""", newtonsoft);

        var binary = Assert.IsType<BinaryCriteria>(CreateValueReplacer().Process(criteria));
        var values = Assert.IsAssignableFrom<IEnumerable>(Assert.IsType<ValueCriteria>(binary.RightOperand).Value);
        Assert.Equal(new object?[] { text, "abc", null }, values.Cast<object?>());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void The_Original_Text_Is_Written_Back(bool newtonsoft)
    {
        const string json = """[["Name"],"=","2025-01-02T00:00:00"]""";
        var criteria = Parse(json, newtonsoft);
        var settings = new JsonSerializerSettings();
        settings.Converters.Add(new JsonCriteriaConverter());

        Assert.Equal(json, newtonsoft ? JsonConvert.SerializeObject(criteria, settings) :
            System.Text.Json.JsonSerializer.Serialize(criteria, JSON.Defaults.Strict));
    }
}
