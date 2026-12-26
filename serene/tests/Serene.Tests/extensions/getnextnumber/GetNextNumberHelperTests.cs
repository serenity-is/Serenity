namespace Serenity.Extensions;

public class GetNextNumberHelperTests
{
    private class TestRow : Row<TestRow.RowFields>
    {
        public string? Serial { get => fields.Serial[this]; set => fields.Serial[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField Serial = null!;
        }
    }

    [Fact]
    public void GetNextNumber_Returns_First_Number_When_No_Max()
    {
        using var connection = new MockDbConnection()
            .OnDbCommandExecuteReader(_ => new MockDbDataReader());

        var response = GetNextNumberHelper.GetNextNumber(connection,
            new GetNextNumberRequest { Prefix = "AB", Length = 6 }, TestRow.Fields.Serial);

        Assert.Equal(1, response.Number);
        Assert.Equal("AB0001", response.Serial);
    }

    [Fact]
    public void GetNextNumber_Increments_Max_Number()
    {
        using var connection = new MockDbConnection()
            .OnDbCommandExecuteReader(_ => new MockDbDataReader(new { Value = "AB0005" }));

        var response = GetNextNumberHelper.GetNextNumber(connection,
            new GetNextNumberRequest { Prefix = "AB", Length = 6 }, TestRow.Fields.Serial);

        Assert.Equal(6, response.Number);
        Assert.Equal("AB0006", response.Serial);
    }

    [Fact]
    public void GetNextNumber_Returns_First_Number_When_Max_Is_Not_Parsable()
    {
        using var connection = new MockDbConnection()
            .OnDbCommandExecuteReader(_ => new MockDbDataReader(new { Value = "ABxx" }));

        var response = GetNextNumberHelper.GetNextNumber(connection,
            new GetNextNumberRequest { Prefix = "AB", Length = 6 }, TestRow.Fields.Serial);

        Assert.Equal(1, response.Number);
        Assert.Equal("AB0001", response.Serial);
    }

    [Fact]
    public void GetNextNumber_Uses_Empty_Prefix_When_Null()
    {
        using var connection = new MockDbConnection()
            .OnDbCommandExecuteReader(_ => new MockDbDataReader(new { Value = "0007" }));

        var response = GetNextNumberHelper.GetNextNumber(connection,
            new GetNextNumberRequest { Prefix = null, Length = 4 }, TestRow.Fields.Serial);

        Assert.Equal(8, response.Number);
        Assert.Equal("0008", response.Serial);
    }

    [Theory]
    [InlineData("A", 101)]
    [InlineData("A", 1_000_000)]
    [InlineData("ABC", 0)]
    [InlineData("ABC", 2)]
    [InlineData("", -1)]
    public void GetNextNumber_Refuses_A_Length_Out_Of_Range_Before_Querying(string prefix, int length)
    {
        var queried = false;
        using var connection = new MockDbConnection()
            .OnDbCommandExecuteReader(_ =>
            {
                queried = true;
                return new MockDbDataReader();
            });

        var error = Assert.Throws<ValidationError>(() => GetNextNumberHelper.GetNextNumber(connection,
            new GetNextNumberRequest { Prefix = prefix, Length = length }, TestRow.Fields.Serial));

        Assert.Equal("ArgumentOutOfRange", error.ErrorCode);
        Assert.Equal("Length", error.Arguments);
        Assert.False(queried);
    }

    [Theory]
    [InlineData("A", 100, 100)]
    [InlineData("ABC", 3, 4)]
    [InlineData(null, 0, 1)]
    public void GetNextNumber_Accepts_The_Lengths_At_The_Limits(string? prefix, int length, int serialLength)
    {
        using var connection = new MockDbConnection()
            .OnDbCommandExecuteReader(_ => new MockDbDataReader());

        var response = GetNextNumberHelper.GetNextNumber(connection,
            new GetNextNumberRequest { Prefix = prefix, Length = length }, TestRow.Fields.Serial);

        Assert.Equal(serialLength, response.Serial?.Length);
    }

    [Fact]
    public void GetNextNumberRequest_And_Response_Properties_Roundtrip()
    {
        var request = new GetNextNumberRequest { Prefix = "X", Length = 5 };
        Assert.Equal("X", request.Prefix);
        Assert.Equal(5, request.Length);

        var response = new GetNextNumberResponse { Number = 3, Serial = "S" };
        Assert.Equal(3, response.Number);
        Assert.Equal("S", response.Serial);
    }

    [Fact]
    public void GetNextNumber_Reads_The_Values_Of_A_Column_With_A_Fixed_Size()
    {
        using var connection = new MockDbConnection()
            .OnDbCommandExecuteReader(_ => new MockDbDataReader(new { Value = "AB0005    " }));

        Assert.Equal("AB0006", GetNextNumberHelper.GetNextNumber(connection,
            new GetNextNumberRequest { Prefix = "AB", Length = 6 }, TestRow.Fields.Serial).Serial);
    }
}
