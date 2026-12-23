namespace Serenity.Data;

public partial class CriteriaFieldExpressionReplacerTests
{
    [Fact]
    public void Converts_Number_Value_For_StringField()
    {
        var binary = Assert.IsType<BinaryCriteria>(CreateValueReplacer().Process(new Criteria("NormalField") == 7));
        Assert.Equal("7", Assert.IsType<ValueCriteria>(binary.RightOperand).Value);
    }

    [Fact]
    public void Converts_Number_Values_For_StringField()
    {
        var binary = Assert.IsType<BinaryCriteria>(CreateValueReplacer().Process(new BinaryCriteria(new Criteria("NormalField"),
            CriteriaOperator.In, new ValueCriteria(new object[] { 1, "b", 2.5m }))));
        Assert.Equal(new object[] { "1", "b", "2.5" }, ((System.Collections.IEnumerable)Assert.IsType<ValueCriteria>(binary.RightOperand).Value!).Cast<object>());
    }
}
