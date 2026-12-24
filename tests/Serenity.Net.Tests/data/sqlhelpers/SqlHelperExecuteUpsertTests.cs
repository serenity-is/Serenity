namespace Serenity.Data;

public class SqlHelperExecuteUpsertTests
{
    [Fact]
    public void ExecuteUpsert_SetsDialectFromConnection()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .InterceptExecuteNonQuery(args => 1);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "@p1");
        query.SetParam("@p1", 1);
        var parameters = new Dictionary<string, object?> { ["@p1"] = 2 };
        var result = query.ExecuteUpsert(connection, ["Id"], parameters: parameters);

        Assert.Equal(1, result);
        var call = Assert.Single(connection.ExecuteNonQueryCalls);
        Assert.Contains("INSERT INTO", call.CommandText);
        Assert.Contains("NOT EXISTS", call.CommandText);
        Assert.Equal(2, call.Parameters!["@p1"]);
        Assert.Equal(1, query.Params!["@p1"]);
        Assert.Single(parameters);
    }

    [Fact]
    public void ExecuteUpsert_InterceptorHandles_DoesNotExecuteCommand()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .InterceptExecuteNonQuery(args => 1)
            .OnDbCommandExecuteNonQuery(_ => throw new InvalidOperationException("should not execute"));

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");
        var result = query.ExecuteUpsert(connection, ["Id"]);

        Assert.Equal(1, result);
        Assert.Equal(0, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public void ExecuteUpsert_InterceptorReturnsEmpty_ExecutesCommand()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .InterceptExecuteNonQuery(_ => default)
            .OnDbCommandExecuteNonQuery(_ => 1);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");
        var result = query.ExecuteUpsert(connection, ["Id"]);

        Assert.Equal(1, result);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public void ExecuteUpsert_WithExpectedRowsOne_AndZeroRows_Throws()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .OnDbCommandExecuteNonQuery(_ => 0);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");

        var ex = Assert.Throws<InvalidOperationException>(() =>
            query.ExecuteUpsert(connection, ["Id"], ExpectedRows.One));

        Assert.Contains("Query affected 0 rows while 1 expected", ex.Message);
    }

    [Fact]
    public void ExecuteUpsert_WithExpectedRowsZeroOrOne_AndTwoRows_Throws()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .OnDbCommandExecuteNonQuery(_ => 2);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");

        var ex = Assert.Throws<InvalidOperationException>(() =>
            query.ExecuteUpsert(connection, ["Id"], ExpectedRows.ZeroOrOne));

        Assert.Contains("Query affected 2 rows while 0 or 1 expected", ex.Message);
    }

    [Fact]
    public void ExecuteUpsert_WithUnsupportedDialect_FallsBackToUpdateThenInsert()
    {
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(_ => 1);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");
        var result = query.ExecuteUpsert(connection, ["Id"]);

        // update affects 1 row so insert is not executed
        Assert.Equal(1, result);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public void ExecuteUpsert_WithUnsupportedDialect_AndOnlyKeyFields_UsesNoOpUpdate()
    {
        var calls = 0;
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                if (++calls == 1)
                {
                    Assert.Contains("UPDATE [Table] SET [Id] = Id", command.CommandText, StringComparison.Ordinal);
                    Assert.Contains("WHERE", command.CommandText, StringComparison.Ordinal);
                    return 0;
                }

                Assert.Contains("INSERT INTO [Table] ([Id])", command.CommandText, StringComparison.Ordinal);
                return 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "1");

        var result = query.ExecuteUpsert(connection, ["Id"]);

        Assert.Equal(1, result);
        Assert.Equal(2, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public void ExecuteUpsert_WithUnsupportedDialect_AndOnlyKeyFields_DoesNotInsertWhenKeyMatches()
    {
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                Assert.Contains("UPDATE [Table] SET [Id] = Id", command.CommandText, StringComparison.Ordinal);
                return 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "1");

        var result = query.ExecuteUpsert(connection, ["Id"]);

        Assert.Equal(1, result);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public void ExecuteUpsert_WithUnsupportedDialect_AndUpdateMissed_ExecutesInsert()
    {
        var calls = 0;
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                Assert.Equal(2, command.Parameters["@p1"].Value);
                return ++calls <= 1 ? 0 : 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "@p1");
        query.SetParam("@p1", 1);
        var parameters = new Dictionary<string, object?> { ["@p1"] = 2 };
        var result = query.ExecuteUpsert(connection, ["Id"], parameters: parameters);

        // update affects 0 rows so insert is executed too
        Assert.Equal(1, result);
        Assert.Equal(2, connection.DbCommandExecuteNonQueryCallCount);
        Assert.Equal(1, query.Params!["@p1"]);
        Assert.Single(parameters);
    }

    [Fact]
    public void ExecuteUpsert_WithUnsupportedDialect_MergesParameterOverridesCaseInsensitively()
    {
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                Assert.Single(command.Parameters);
                Assert.Equal(2, ((IDbDataParameter)command.Parameters[0]!).Value);
                return 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "@p1");
        query.SetParam("@p1", 1);
        var parameters = new Dictionary<string, object?> { ["@P1"] = 2 };

        var result = query.ExecuteUpsert(connection, ["Id"], parameters: parameters);

        Assert.Equal(1, result);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
        Assert.Equal(1, query.Params!["@p1"]);
        Assert.Single(parameters);
    }

    [Fact]
    public void ExecuteUpsert_WithUnsupportedDialect_AndNullKeyParameter_UsesIsNullInFallback()
    {
        string? updateSql = null;
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                updateSql = command.CommandText;
                return 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "@id").SetTo("X", "@x");
        query.SetParam("@id", 1);
        query.SetParam("@x", "test");
        var parameters = new Dictionary<string, object?> { ["@id"] = null };

        var result = query.ExecuteUpsert(connection, ["Id"], parameters: parameters);

        Assert.Equal(1, result);
        Assert.EndsWith("WHERE Id IS NULL", updateSql, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ExecuteUpsert_With_A_Null_Key_Updates_The_Record_With_A_Null(bool async)
    {
        using var actual = new Microsoft.Data.Sqlite.SqliteConnection("Data Source=:memory:");
        actual.Open();
        using var connection = new WrappedConnection(actual, SqliteDialect.Instance);
        SqlHelper.ExecuteNonQuery(connection, "CREATE TABLE T (Id INTEGER PRIMARY KEY, Code TEXT UNIQUE, Name TEXT)");

        foreach (var (code, name) in new[] { (null, "a"), ("x", "b"), (null, "c"), ("x", "d") })
        {
            var insert = new SqlInsert("T").Set("Code", code).Set("Name", name);
            Assert.Equal(1, async ?
                await insert.ExecuteUpsertAsync(connection, ["Code"], cancellationToken: TestContext.Current.CancellationToken) :
                insert.ExecuteUpsert(connection, ["Code"]));
        }

        Assert.Equal("c,d", SqlHelper.ExecuteScalar(connection, "SELECT group_concat(Name) FROM (SELECT Name FROM T ORDER BY Id)"));
    }

    /// <remarks>
    /// The unique index allows them, and earlier versions added another one with each call.
    /// </remarks>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ExecuteUpsert_Changes_Nothing_When_Several_Records_Have_The_Null_Key(bool async)
    {
        using var actual = new Microsoft.Data.Sqlite.SqliteConnection("Data Source=:memory:");
        actual.Open();
        using var connection = new WrappedConnection(actual, SqliteDialect.Instance);
        SqlHelper.ExecuteNonQuery(connection, """
            CREATE TABLE T (Tenant INTEGER, Code TEXT, Name TEXT, UNIQUE (Tenant, Code));
            INSERT INTO T VALUES (NULL, 'x', 'a'), (NULL, 'x', 'b'), (NULL, 'y', 'c'), (1, 'x', 'd');
            """);

        async Task upsert(string code)
        {
            var insert = new SqlInsert("T").Set("Tenant", (int?)null).Set("Code", code).Set("Name", "new");
            if (async)
                await insert.ExecuteUpsertAsync(connection, ["Tenant", "Code"], cancellationToken: TestContext.Current.CancellationToken);
            else
                insert.ExecuteUpsert(connection, ["Tenant", "Code"]);
        }

        await Assert.ThrowsAsync<InvalidOperationException>(() => upsert("x"));
        // the ones with another value in the other field of the key don't count
        await upsert("y");
        await upsert("z");

        Assert.Equal("a,b,new,d,new", SqlHelper.ExecuteScalar(connection, "SELECT group_concat(Name) FROM (SELECT Name FROM T ORDER BY rowid)"));
    }

    [Fact]
    public void ExecuteUpsert_NullQuery_ThrowsArgumentNullException()
    {
        using var connection = new MockDbConnection();

        Assert.Throws<ArgumentNullException>(() =>
            SqlHelper.ExecuteUpsert(null, connection, ["Id"]));
    }

    [Fact]
    public void ExecuteUpsert_NullConnection_ThrowsArgumentNullException()
    {
        var query = new SqlInsert("Table").SetTo("Id", "1");

        Assert.Throws<ArgumentNullException>(() =>
            query.ExecuteUpsert(null, ["Id"]));
    }

    [Fact]
    public async Task ExecuteUpsertAsync_SetsDialectFromConnection()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .InterceptExecuteNonQuery(args => 1);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "@p1");
        query.SetParam("@p1", 1);
        var parameters = new Dictionary<string, object?> { ["@p1"] = 2 };
        var result = await query.ExecuteUpsertAsync(connection, ["Id"], parameters: parameters,
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Equal(1, result);
        var call = Assert.Single(connection.ExecuteNonQueryCalls);
        Assert.Contains("INSERT INTO", call.CommandText);
        Assert.Contains("NOT EXISTS", call.CommandText);
        Assert.True(call.IsAsync);
        Assert.Equal(2, call.Parameters!["@p1"]);
        Assert.Equal(1, query.Params!["@p1"]);
        Assert.Single(parameters);
    }

    [Fact]
    public async Task ExecuteUpsertAsync_InterceptorHandles_DoesNotExecuteCommand()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .InterceptExecuteNonQuery(args => 1)
            .OnDbCommandExecuteNonQuery(_ => throw new InvalidOperationException("should not execute"));

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");
        var result = await query.ExecuteUpsertAsync(connection, ["Id"],
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Equal(1, result);
        Assert.Equal(0, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public async Task ExecuteUpsertAsync_WithUnsupportedDialect_FallsBackToUpdateThenInsert()
    {
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(_ => 1);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");
        var result = await query.ExecuteUpsertAsync(connection, ["Id"],
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Equal(1, result);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public async Task ExecuteUpsertAsync_WithUnsupportedDialect_AndOnlyKeyFields_UsesNoOpUpdate()
    {
        var calls = 0;
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                if (++calls == 1)
                {
                    Assert.Contains("UPDATE [Table] SET [Id] = Id", command.CommandText, StringComparison.Ordinal);
                    Assert.Contains("WHERE", command.CommandText, StringComparison.Ordinal);
                    return 0;
                }

                Assert.Contains("INSERT INTO [Table] ([Id])", command.CommandText, StringComparison.Ordinal);
                return 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "1");

        var result = await query.ExecuteUpsertAsync(connection, ["Id"],
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Equal(1, result);
        Assert.Equal(2, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public async Task ExecuteUpsertAsync_WithUnsupportedDialect_AndOnlyKeyFields_DoesNotInsertWhenKeyMatches()
    {
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                Assert.Contains("UPDATE [Table] SET [Id] = Id", command.CommandText, StringComparison.Ordinal);
                return 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "1");

        var result = await query.ExecuteUpsertAsync(connection, ["Id"],
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Equal(1, result);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public async Task ExecuteUpsertAsync_WithUnsupportedDialect_AndNullKeyParameter_UsesIsNullInFallback()
    {
        string? updateSql = null;
        using var connection = new MockDbConnection { Dialect = new UnknownUpsertDialect() }
            .OnDbCommandExecuteNonQuery(command =>
            {
                updateSql = command.CommandText;
                return 1;
            });

        var query = new SqlInsert("Table").SetTo("Id", "@id").SetTo("X", "@x");
        query.SetParam("@id", 1);
        query.SetParam("@x", "test");
        var parameters = new Dictionary<string, object?> { ["@id"] = DBNull.Value };

        var result = await query.ExecuteUpsertAsync(connection, ["Id"], parameters: parameters,
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Equal(1, result);
        Assert.EndsWith("WHERE Id IS NULL", updateSql, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(1, connection.DbCommandExecuteNonQueryCallCount);
    }

    [Fact]
    public async Task ExecuteUpsertAsync_WithExpectedRowsOne_AndZeroRows_Throws()
    {
        using var connection = new MockDbConnection { Dialect = SqlServer2012Dialect.Instance }
            .OnDbCommandExecuteNonQuery(_ => 0);

        var query = new SqlInsert("Table").SetTo("Id", "1").SetTo("X", "2");

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            query.ExecuteUpsertAsync(connection, ["Id"], ExpectedRows.One,
                cancellationToken: TestContext.Current.CancellationToken));
    }

    private class UnknownUpsertDialect : SqlServer2012Dialect
    {
        public override string ServerType => "UnknownServer";
    }
}
