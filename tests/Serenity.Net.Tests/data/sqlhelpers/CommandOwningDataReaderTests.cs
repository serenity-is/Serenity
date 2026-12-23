using Microsoft.Data.Sqlite;
using System.Data.Common;
using System.Threading;

namespace Serenity.Data;

public class CommandOwningDataReaderTests
{
    private sealed class AsyncReader : MockDbDataReader
    {
        public List<string> Calls { get; } = [];

        public override Task<bool> ReadAsync(CancellationToken cancellationToken)
        {
            Calls.Add("Read");
            cancellationToken.ThrowIfCancellationRequested();
            return Task.FromResult(true);
        }

        public override Task<bool> NextResultAsync(CancellationToken cancellationToken)
        {
            Calls.Add("NextResult");
            return Task.FromResult(true);
        }

        public override Task<bool> IsDBNullAsync(int ordinal, CancellationToken cancellationToken)
        {
            Calls.Add("IsDBNull");
            return Task.FromResult(true);
        }

        public override Task CloseAsync()
        {
            Calls.Add("Close");
            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task Async_Calls_Are_Passed_To_The_Reader()
    {
        var token = TestContext.Current.CancellationToken;
        var inner = new AsyncReader();
        var command = new MockDbCommand();
        var reader = new CommandOwningDataReader(inner, command);

        Assert.True(await reader.ReadAsync(token));
        Assert.True(await reader.IsDBNullAsync(0, token));
        Assert.True(await reader.NextResultAsync(token));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => reader.ReadAsync(new CancellationToken(true)));
        await reader.CloseAsync();
        await reader.CloseAsync();

        Assert.Equal(["Read", "IsDBNull", "NextResult", "Read", "Close"], inner.Calls);
        Assert.Equal(1, command.DisposeCalls);
    }

    [Fact]
    public async Task GetFieldValue_Converts_Like_The_Reader()
    {
        var token = TestContext.Current.CancellationToken;
        var id = Guid.NewGuid();
        using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync(token);
        var command = connection.CreateCommand();
        command.CommandText = $"SELECT '{id.ToString().ToUpperInvariant()}'";
        await using DbDataReader reader = new CommandOwningDataReader(await command.ExecuteReaderAsync(token), command);

        Assert.True(await reader.ReadAsync(token));
        Assert.Equal(id, reader.GetFieldValue<Guid>(0));
        Assert.Equal(id, await reader.GetFieldValueAsync<Guid>(0, token));
    }
}
