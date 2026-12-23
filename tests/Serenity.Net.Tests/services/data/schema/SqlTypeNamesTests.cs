namespace Serenity.Data.Schema;

public class SqlTypeNamesTests
{
    [Theory]
    [InlineData("VARCHAR(50)", "String", null)]
    [InlineData("NUMERIC(10, 2)", "Decimal", null)]
    [InlineData("TIMESTAMP(6)", "DateTime", null)]
    [InlineData("TIMESTAMP(6) WITH TIME ZONE", "DateTimeOffset", null)]
    [InlineData("timestamp", "DateTime", null)]
    [InlineData("mediumint", "Int32", null)]
    [InlineData("rowversion", "ByteArray", "byte[]")]
    [InlineData("geometry", "Stream", null)]
    public void ToFieldType_Ignores_The_Length(string sqlTypeName, string expected, string? expectedDataType)
    {
        Assert.Equal(expected, SqlTypeNames.ToFieldType(sqlTypeName, 0, out var dataType));
        Assert.Equal(expectedDataType, dataType);
    }

    [Theory]
    [InlineData(16, "ByteArray")]
    [InlineData(0, "Stream")]
    [InlineData(1000, "Stream")]
    public void ToFieldType_Depends_On_The_Size_For_VarBinary(int size, string expected)
    {
        Assert.Equal(expected, SqlTypeNames.ToFieldType("varbinary", size, out _));
    }
}
