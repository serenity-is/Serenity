namespace Serenity.CodeGenerator;

public partial class RowTemplateTests
{
    [Theory]
    [InlineData("a\"b", "Customer", """TableName("[a\"b].[Customer]")]""")]
    [InlineData("test", "a\\\"b", """TableName("[test].[a\\\"b]")]""")]
    [InlineData(null, "a\"b", """TableName("a\"b")]""")]
    public void Schema_And_Table_Names_Are_Quoted(string? schema, string table, string expected)
    {
        var model = new CustomerEntityModel
        {
            Schema = schema,
            Tablename = table
        };

        Assert.Contains(", " + expected + "\n", RenderTemplate(model).Replace("\r", ""));
    }
}
