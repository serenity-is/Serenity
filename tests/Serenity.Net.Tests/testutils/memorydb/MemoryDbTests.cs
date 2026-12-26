using Microsoft.Data.Sqlite;

namespace Serenity.Testing;

public class MemoryDbTests
{
    [Fact]
    public void RestoreSnapshots_Restores_The_Attached_Schemas()
    {
        using var db = new TwoKeysMemoryDb();
        db.Default.EnsureSchema("one");
        db.Default.EnsureSchema("two");
        foreach (var table in new[] { "A", "one.B", "two.C" })
            db.Execute($"CREATE TABLE {table}(X INTEGER)");
        db.Execute("INSERT INTO one.B VALUES (1)");
        db.CreateSnapshots();

        foreach (var table in new[] { "A", "one.B", "two.C" })
            db.Execute($"INSERT INTO {table} VALUES (2)");
        db.RestoreSnapshots();

        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM A"));
        Assert.Equal(1, db.Scalar("SELECT COUNT(*) FROM one.B"));
        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM two.C"));
    }

    [Fact]
    public void RestoreSnapshots_Empties_A_Schema_Attached_After_The_Snapshot()
    {
        using var db = new TwoKeysMemoryDb();
        db.CreateSnapshots();
        db.Default.EnsureSchema("late");
        db.Execute("CREATE TABLE late.A(X INTEGER)");
        db.RestoreSnapshots();

        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM late.sqlite_master"));
    }

    [Fact]
    public void CreateSnapshots_Replaces_The_Former_Snapshot()
    {
        using var db = new TwoKeysMemoryDb();
        db.CreateSnapshots();
        db.Execute("CREATE TABLE A(X INTEGER)");
        db.CreateSnapshots();
        db.Execute("INSERT INTO A VALUES (1)");
        db.RestoreSnapshots();

        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM A"));
    }

    [Fact]
    public void RestoreSnapshots_Throws_While_Another_Connection_Has_A_Transaction()
    {
        using var db = new TwoKeysMemoryDb();
        db.Execute("CREATE TABLE A(X INTEGER)");
        db.CreateSnapshots();
        db.Default.RestoreTimeout = TimeSpan.FromMilliseconds(100);

        using var other = new SqliteConnection(db.TryGetConnectionString("Default").ConnectionString);
        other.Open();
        using (var transaction = other.BeginTransaction())
        {
            using var command = other.CreateCommand();
            command.Transaction = transaction;
            command.CommandText = "INSERT INTO A VALUES (1)";
            command.ExecuteNonQuery();

            Assert.IsType<SqliteException>(Assert.Throws<InvalidOperationException>(db.RestoreSnapshots).InnerException);
            transaction.Commit();
        }

        db.RestoreSnapshots();
        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM A"));
    }

    [Fact]
    public async Task RestoreSnapshots_Waits_For_The_End_Of_A_Transaction()
    {
        using var db = new TwoKeysMemoryDb();
        db.Execute("CREATE TABLE A(X INTEGER)");
        db.CreateSnapshots();

        using var other = new SqliteConnection(db.TryGetConnectionString("Default").ConnectionString);
        other.Open();
        var transaction = other.BeginTransaction();
        using (var command = other.CreateCommand())
        {
            command.Transaction = transaction;
            command.CommandText = "INSERT INTO A VALUES (1)";
            command.ExecuteNonQuery();
        }

        var commit = Task.Run(async () =>
        {
            await Task.Delay(300);
            transaction.Commit();
        }, TestContext.Current.CancellationToken);

        db.RestoreSnapshots();
        await commit;

        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM A"));
    }

    [Fact]
    public void Reset_Drops_The_Tables_Without_A_Snapshot_And_Keeps_The_Database()
    {
        using var db = new TwoKeysMemoryDb();
        db.Default.EnsureSchema("one");
        db.Execute("CREATE TABLE A(X INTEGER)");
        db.Execute("CREATE TABLE one.B(X INTEGER)");
        db.Execute("CREATE TABLE C(X INTEGER)", "Second");
        var connectionString = db.TryGetConnectionString("Default").ConnectionString;

        db.Reset();

        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM sqlite_master"));
        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM one.sqlite_master"));
        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM sqlite_master", "Second"));
        Assert.Equal(connectionString, db.TryGetConnectionString("Default").ConnectionString);
    }

    [Fact]
    public void Reset_Restores_The_Snapshot()
    {
        using var db = new TwoKeysMemoryDb();
        db.Execute("CREATE TABLE A(X INTEGER)");
        db.CreateSnapshots();
        db.Execute("INSERT INTO A VALUES (1)");
        db.Execute("CREATE TABLE B(X INTEGER)");

        db.Reset();

        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM A"));
        Assert.Equal(1, db.Scalar("SELECT COUNT(*) FROM sqlite_master"));
    }

    [Fact]
    public void Dispose_Sets_The_Dialect_Back()
    {
        var old = SqlSettings.SetLocalDialect(MySqlDialect.Instance);
        try
        {
            using (new TwoKeysMemoryDb())
                Assert.Same(SqliteDialect.Instance, SqlSettings.DefaultDialect);

            Assert.Same(MySqlDialect.Instance, SqlSettings.DefaultDialect);
        }
        finally
        {
            SqlSettings.SetLocalDialect(old);
        }
    }

    [Fact]
    public void A_Fallback_Key_Has_The_Functions_And_Schemas_Of_Its_Database()
    {
        using var db = new TwoKeysMemoryDb();
        db.Default.FallbackFor.Add("Other");
        db.Default.EnsureSchema("one");
        db.Default.CreateFunction<long, long>("TWICE", x => x * 2);
        db.Execute("CREATE TABLE one.B(X INTEGER)", "Other");

        Assert.Same(db.Default, db.GetDbInstanceByKey("other"));
        Assert.Null(db.GetDbInstanceByKey("Unknown"));
        Assert.Equal(6, db.Scalar("SELECT TWICE(3)", "Other"));
        Assert.Equal(0, db.Scalar("SELECT COUNT(*) FROM one.B"));
    }
}
