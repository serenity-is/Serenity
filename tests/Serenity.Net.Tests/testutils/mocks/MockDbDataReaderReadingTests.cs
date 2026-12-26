namespace Serenity.Testing;

public class MockDbDataReaderReadingTests
{
    [Fact]
    public void GetOrdinal_Ignores_Case_But_Prefers_The_Same_Casing()
    {
        using var reader = new MockDbDataReader(["name", "Name", "ID"], [new { ID = 5 }]);

        Assert.Equal(1, reader.GetOrdinal("Name"));
        Assert.Equal(0, reader.GetOrdinal("NAME"));
        Assert.Equal(2, reader.GetOrdinal("Id"));
        Assert.True(reader.Read());
        Assert.Equal(5, reader["id"]);
    }

    [Fact]
    public void GetOrdinal_Throws_For_An_Unknown_Column()
    {
        using var reader = new MockDbDataReader(new { ID = 5 });

        Assert.Throws<IndexOutOfRangeException>(() => reader.GetOrdinal("Name"));
    }

    [Fact]
    public void Has_No_Row_Before_The_First_Read_And_After_The_Last()
    {
        using var reader = new MockDbDataReader(new { ID = 1 }, new { ID = 2 });

        Assert.Throws<InvalidOperationException>(() => reader.GetInt32(0));
        Assert.True(reader.Read());
        Assert.True(reader.Read());
        Assert.Equal(2, reader.GetInt32(0));
        Assert.False(reader.Read());
        Assert.False(reader.Read());
        Assert.Throws<InvalidOperationException>(() => reader.GetInt32(0));
    }

    [Fact]
    public async Task DisposeAsync_Closes_The_Reader()
    {
        var reader = new MockDbDataReader(new { ID = 1 });
        await reader.DisposeAsync();

        Assert.True(reader.IsClosed);
    }

    [Theory]
    [InlineData("SELECT T0.Id, COUNT(*), T0.Name FROM T T0", "Id||Name")]
    [InlineData("SELECT NULL, Id FROM T", "|Id")]
    [InlineData("SELECT 1, A + B, Id FROM T", "||Id")]
    [InlineData("SELECT T0.A + T0.B, dbo.T0.Id FROM T T0", "|Id")]
    [InlineData("SELECT MAX(T0.Id) FROM T T0", "")]
    [InlineData("SELECT COALESCE(A, B) Foo, C Bar FROM T", "Foo|Bar")]
    [InlineData("SELECT T0.Id AS [Id], T0.[Full Name] FROM T T0", "Id|Full Name")]
    [InlineData("SELECT DISTINCT TOP 10 Id, Name FROM T", "Id|Name")]
    [InlineData("SELECT TOP (10) Id, Name FROM T", "Id|Name")]
    [InlineData("SELECT (SELECT 1) AS A, 'x, y' AS B, CASE WHEN Q=1 THEN 2 ELSE 3 END AS C FROM T", "A|B|C")]
    [InlineData("SELECT CASE WHEN Q=1 THEN 2 ELSE 3 END, C FROM T", "|C")]
    [InlineData("SELECT A * B AS C, D FROM T", "C|D")]
    [InlineData("SELECT\nT0.\"Id\" AS \"Id\",\nT0.[Name] AS [Name] \nFROM T T0", "Id|Name")]
    [InlineData("SELECT T0.Id AS Id, T0.Name AS 'My Name' FROM T T0", "Id|My Name")]
    public void ParseSelectFieldAliases_Keeps_The_Positions(string commandText, string expected)
    {
        Assert.Equal(expected.Split('|'), MockDbDataReader.ParseSelectFieldAliases(commandText));
    }

    [Theory]
    [InlineData("")]
    [InlineData("UPDATE T SET A = 1")]
    [InlineData("SELECT * FROM T")]
    [InlineData("SELECT T0.* FROM T T0")]
    public void ParseSelectFieldAliases_Is_Empty_When_There_Are_No_Known_Columns(string commandText)
    {
        Assert.Empty(MockDbDataReader.ParseSelectFieldAliases(commandText));
    }

    [Fact]
    public void Reads_The_Columns_After_One_Without_A_Name()
    {
        using var reader = new MockDbDataReader("SELECT T0.Id, COUNT(*), T0.Name FROM T T0", new { Id = 5, Name = "A" });

        Assert.True(reader.Read());
        Assert.Equal(5, reader.GetInt32(0));
        Assert.True(reader.IsDBNull(1));
        Assert.Equal("A", reader.GetString(2));
    }
}
