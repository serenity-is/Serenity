namespace Serenity.Testing;

public class MockDbParameterCollectionTests
{
    [Fact]
    public void Contains_Finds_The_Parameter_Object()
    {
        using var command = new MockDbCommand();
        var added = command.CreateParameter();
        added.ParameterName = "@a";
        added.Value = "1";
        command.Parameters.Add(added);

        Assert.True(command.Parameters.Contains(added));
        Assert.True(command.Parameters.Contains("@a"));
        Assert.False(command.Parameters.Contains(command.CreateParameter()));
    }
}
