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

    private class ConnectionWithStateChange : MockDbConnection
    {
        public override void Open()
        {
            base.Open();
            OnStateChange(new(System.Data.ConnectionState.Closed, System.Data.ConnectionState.Open));
        }
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(true, true)]
    public async Task The_First_Query_Is_Not_Retried_Without_The_Transaction(bool async, bool scalar)
    {
        var token = TestContext.Current.CancellationToken;
        var calls = 0;
        using var actual = new ConnectionWithStateChange()
            .OnDbCommandExecuteReader(_ => ++calls > 0 ? throw new System.Data.SqlClient.SqlException(10054) : null)
            .OnDbCommandExecuteScalar(_ => ++calls > 0 ? throw new System.Data.SqlClient.SqlException(10054) : null);
        using var connection = new WrappedConnection(actual, SqlServer2012Dialect.Instance);
        using var uow = new UnitOfWork(connection, deferStart: true);

        await Assert.ThrowsAsync<System.Data.SqlClient.SqlException>(async () =>
        {
            if (scalar)
                _ = async ? await SqlHelper.ExecuteScalarAsync(uow.Connection, "SELECT 1", cancellationToken: token) :
                    SqlHelper.ExecuteScalar(uow.Connection, "SELECT 1");
            else
                using (async ? await SqlHelper.ExecuteReaderAsync(uow.Connection, "SELECT 1", null, cancellationToken: token) :
                    SqlHelper.ExecuteReader(uow.Connection, "SELECT 1", null)) { }
        });

        Assert.Equal(1, calls);
        Assert.NotNull(connection.CurrentTransaction);
    }
}
