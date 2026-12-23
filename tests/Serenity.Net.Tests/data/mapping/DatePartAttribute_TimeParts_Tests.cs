namespace Serenity.Data.Mapping;

public class DatePartAttribute_TimeParts_Tests
{
    [Fact]
    public void Oracle_Takes_The_Time_From_A_Timestamp()
    {
        Assert.Equal("EXTRACT(HOUR FROM CAST(D AS TIMESTAMP))", new DatePartAttribute(DateParts.Hour, "D").ToString(OracleDialect.Instance));
        Assert.Equal("EXTRACT(MINUTE FROM CAST(D AS TIMESTAMP))", new DatePartAttribute(DateParts.Minute, "D").ToString(OracleDialect.Instance));
        Assert.Equal("FLOOR(EXTRACT(SECOND FROM CAST(D AS TIMESTAMP)))", new DatePartAttribute(DateParts.Second, "D").ToString(OracleDialect.Instance));
        Assert.Equal("EXTRACT(DAY FROM D)", new DatePartAttribute(DateParts.Day, "D").ToString(OracleDialect.Instance));
    }

    [Fact]
    public void The_Second_Has_No_Fraction()
    {
        Assert.Equal("FLOOR(EXTRACT(SECOND FROM D))", new DatePartAttribute(DateParts.Second, "D").ToString(PostgresDialect.Instance));
        Assert.Equal("FLOOR(EXTRACT(SECOND FROM D))", new DatePartAttribute(DateParts.Second, "D").ToString(FirebirdDialect.Instance));
        Assert.Equal("EXTRACT(SECOND FROM D)", new DatePartAttribute(DateParts.Second, "D").ToString(MySqlDialect.Instance));
    }
}
