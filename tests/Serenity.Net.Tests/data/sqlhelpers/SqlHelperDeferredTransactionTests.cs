using Microsoft.Data.Sqlite;

namespace Serenity.Data;

public class SqlHelperDeferredTransactionTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task The_First_Command_Is_In_The_Transaction_That_Starts_With_It(bool async)
    {
        var token = TestContext.Current.CancellationToken;
        var connectionString = $"Data Source=T{Guid.NewGuid():N};Mode=Memory;Cache=Shared";
        using var keepOpen = new SqliteConnection(connectionString);
        SqlHelper.ExecuteNonQuery(keepOpen, "CREATE TABLE T (Id INTEGER)");

        using (var connection = new WrappedConnection(new SqliteConnection(connectionString), SqliteDialect.Instance))
        using (var uow = new UnitOfWork(connection, deferStart: true))
        {
            Assert.False(uow.HasStartedTransaction);
            if (async)
                await SqlHelper.ExecuteNonQueryAsync(uow.Connection, "INSERT INTO T VALUES (1)", cancellationToken: token);
            else
                SqlHelper.ExecuteNonQuery(uow.Connection, "INSERT INTO T VALUES (1)");
            Assert.True(uow.HasStartedTransaction);
            // it isn't committed
        }

        Assert.Equal(0L, SqlHelper.ExecuteScalar(keepOpen, "SELECT COUNT(*) FROM T"));
    }
}
