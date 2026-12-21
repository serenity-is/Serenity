namespace Serenity.Data;

public class DefaultSensitiveTableRegistryTests
{
    [Theory]
    [InlineData(null, "aud_Events", true)]
    [InlineData("dbo", "AUD_Changes", true)]
    [InlineData("public", "aud_Events", true)]
    // a pattern without a schema is a table of any schema, e.g. of the one of the user in Oracle
    [InlineData("APP", "AUD_EVENTS", true)]
    [InlineData("sales", "aud_Events", true)]
    [InlineData("APP", "AUDITS", false)]
    [InlineData("dbo", "Audits", false)]
    [InlineData("dbo", "Log1", true)]
    [InlineData("dbo", "Log12", false)]
    [InlineData("sales", "Payments", true)]
    [InlineData("dbo", "Payments", false)]
    [InlineData("hr", "Salaries", true)]
    public void A_Pattern_Matches_Its_Tables(string? schema, string table, bool sensitive)
    {
        var registry = DefaultSensitiveTableRegistry.FromPatterns(["aud_*", "Log?", "sales.Payments", "[hr].[Salaries]", "", " "]);

        Assert.Equal(sensitive, registry.IsSensitive(schema, table));
    }

    [Fact]
    public void The_Tables_Of_The_Rows_And_The_Patterns_Of_The_Assemblies_Are_Collected()
    {
        var registry = new DefaultSensitiveTableRegistry(new MockTypeSource(
            [typeof(SensitiveTestUserRow)], [new SensitiveTablesAttribute("acc_*", "acc_*")]));

        Assert.Equal(["acc_*", "app.Members"], registry.Patterns.Select(x => x.ToString()));
        Assert.True(registry.IsSensitive("app", "Members"));
        Assert.True(registry.IsSensitive(null, "acc_Sessions"));
        Assert.False(registry.IsSensitive(null, "Members"));
    }

    [Fact]
    public void Parse_Splits_The_Schema_And_Unquotes()
    {
        Assert.Equal(new SensitiveTablePattern("sales", "Payments"), SensitiveTablePattern.Parse("\"sales\".\"Payments\""));
        Assert.Equal(new SensitiveTablePattern(null, "acc_*"), SensitiveTablePattern.Parse(" acc_* "));
        Assert.Null(SensitiveTablePattern.Parse("  "));
    }
}
