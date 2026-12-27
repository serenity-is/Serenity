namespace Serenity.Testing;

public class RowExpressionListTests
{
    [Fact]
    public void Finds_Names_Without_Brackets_And_Lower_Case_Alias()
    {
        Assert.Collection(RowExpressionList.FindProblems([typeof(ExpressionsRow)]),
            x => Assert.EndsWith("NoBrackets: put the column in brackets in T0.Name", x),
            x => Assert.EndsWith("LowerCase: write T0 instead of t0 in t0.[Name]", x));
    }

    private class ExpressionsRow
    {
        [Expression("CONCAT(T0.Name, '')")]
        public string? NoBrackets { get; set; }

        [Expression("t0.[Name]")]
        public string? LowerCase { get; set; }

        [Expression("dbo.GetPrice(T0.[Id]) + 1.5 + jOther.[Value] + 't0.Name'")]
        public string? Right { get; set; }

        public string? NoExpression { get; set; }
    }
}
