namespace Serenity.Data;

public class SqlInsert_Upsert_Tests
{
    [Fact]
    public void ToUpsertString_FormatsForSqlServer()
    {
        var query = new SqlInsert("TestTable")
            .Dialect(SqlServer2012Dialect.Instance)
            .Set("KeyField", "x")
            .Set("DataField", "y");

        Assert.Equal(
            Normalize.Sql(
                """
                INSERT INTO [TestTable] ([KeyField], [DataField])
                SELECT @p1, @p2 WHERE NOT EXISTS (
                    SELECT 1 FROM [TestTable] WITH (UPDLOCK, SERIALIZABLE)
                    WHERE ([KeyField] = @p1 OR ([KeyField] IS NULL AND @p1 IS NULL)));
                IF @@ROWCOUNT = 0
                BEGIN
                   UPDATE [TestTable] SET [DataField] = @p2 WHERE ([KeyField] = @p1 OR ([KeyField] IS NULL AND @p1 IS NULL));
                   IF @@ROWCOUNT = 0
                      INSERT INTO [TestTable] ([KeyField], [DataField]) VALUES (@p1, @p2);
                END
                """),
            Normalize.Sql(query.ToUpsertString(["KeyField"])));
    }

    [Fact]
    public void ToUpsertString_FormatsForSqlite()
    {
        var query = new SqlInsert("TestTable")
            .Dialect(SqliteDialect.Instance)
            .Set("KeyField", "x")
            .Set("DataField", "y");

        Assert.Equal(
            Normalize.Sql(
                """
                INSERT INTO [TestTable] ([KeyField], [DataField])
                VALUES (@p1, @p2)
                ON CONFLICT ([KeyField])
                DO UPDATE SET [DataField] = excluded.[DataField]
                """),
            Normalize.Sql(query.ToUpsertString(["KeyField"])));
    }

    [Fact]
    public void ToUpsertString_FormatsForPostgres()
    {
        var query = new SqlInsert("TestTable")
            .Dialect(PostgresDialect.Instance)
            .Set("KeyField", "x")
            .Set("DataField", "y");

        Assert.Equal(
            Normalize.Sql(
                """
                INSERT INTO [TestTable] ([KeyField], [DataField])
                VALUES (@p1, @p2)
                ON CONFLICT ([KeyField])
                DO UPDATE SET [DataField] = excluded.[DataField]
                """),
            Normalize.Sql(query.ToUpsertString(["KeyField"])));
    }

    [Fact]
    public void ToUpsertString_FormatsForMySql()
    {
        var query = new SqlInsert("TestTable")
            .Dialect(MySqlDialect.Instance)
            .Set("KeyField", "x")
            .Set("DataField", "y");

        Assert.Equal(
            Normalize.Sql(
                """
                INSERT INTO [TestTable] ([KeyField], [DataField])
                VALUES (@p1, @p2)
                ON DUPLICATE KEY UPDATE [DataField] = IF([KeyField] <=> @p1, @p2, (SELECT NULL FROM DUAL WHERE NOT ([KeyField] <=> @p1) UNION ALL SELECT NULL))
                """),
            Normalize.Sql(query.ToUpsertString(["KeyField"])));
    }

    [Fact]
    public void ToUpsertString_FormatsForOracle()
    {
        var query = new SqlInsert("TestTable")
            .Dialect(OracleDialect.Instance)
            .Set("KeyField", "x")
            .Set("DataField", "y");

        Assert.Equal(
            Normalize.Sql(
                """
                MERGE INTO [TestTable] t
                USING (SELECT @p1 AS [KeyField], @p2 AS [DataField] FROM dual) s
                ON ((t.[KeyField] = s.[KeyField] OR (t.[KeyField] IS NULL AND s.[KeyField] IS NULL)))
                WHEN MATCHED THEN
                    UPDATE SET t.[DataField] = s.[DataField]
                WHEN NOT MATCHED THEN
                    INSERT ([KeyField], [DataField]) VALUES (s.[KeyField], s.[DataField])
                """),
            Normalize.Sql(query.ToUpsertString(["KeyField"])));
    }

    [Fact]
    public void ToUpsertString_FormatsForFirebird()
    {
        var query = new SqlInsert("TestTable")
            .Dialect(FirebirdDialect.Instance)
            .Set("KeyField", "x")
            .Set("DataField", "y");

        Assert.Equal(
            Normalize.Sql(
                """
                UPDATE OR INSERT INTO [TestTable] ([KeyField], [DataField])
                VALUES (@p1, @p2)
                MATCHING ([KeyField])
                """),
            Normalize.Sql(query.ToUpsertString(["KeyField"])));
    }

    [Fact]
    public void ToUpsertString_FormatsDoNothing_WhenOnlyKeyFields()
    {
        var query = new SqlInsert("T")
            .Dialect(SqliteDialect.Instance)
            .Set("ID", 5);

        Assert.Equal(
            Normalize.Sql(
                """
                INSERT INTO [T] ([ID])
                VALUES (@p1)
                ON CONFLICT ([ID])
                DO NOTHING
                """),
            Normalize.Sql(query.ToUpsertString(["ID"])));
    }

    [Fact]
    public void FormatUpsert_MatchesKeyFieldsCaseInsensitively()
    {
        var sql = SqlInsert.FormatUpsert("T",
            [new("UserId", "@p1"), new("Name", "@p2")], ["userid"], SqliteDialect.Instance);

        Assert.Equal(
            Normalize.Sql(
                """
                INSERT INTO [T] ([UserId], [Name])
                VALUES (@p1, @p2)
                ON CONFLICT ([userid])
                DO UPDATE SET [Name] = excluded.[Name]
                """),
            Normalize.Sql(sql));
    }

    [Fact]
    public void FormatUpsert_ThrowsArgumentNullException_ForNullOrEmptyTable()
    {
        Assert.Throws<ArgumentNullException>(() =>
            SqlInsert.FormatUpsert(null, [new("A", "@p1")], ["A"], SqliteDialect.Instance));

        Assert.Throws<ArgumentException>(() =>
            SqlInsert.FormatUpsert("", [new("A", "@p1")], ["A"], SqliteDialect.Instance));
    }

    [Fact]
    public void FormatUpsert_ThrowsArgumentException_ForMissingKeyField()
    {
        Assert.Throws<ArgumentException>(() =>
            SqlInsert.FormatUpsert("T", [new("A", "@p1")], ["Missing"], SqliteDialect.Instance));
    }

    [Fact]
    public void FormatUpsert_ThrowsNotSupportedException_ForUnknownDialect()
    {
        Assert.Throws<NotSupportedException>(() =>
            SqlInsert.FormatUpsert("T", [new ("A", "@p1")], ["A"], new UnknownDialect()));
    }

    [Fact]
    public void ToUpsertString_UsesIsNull_ForNullKeyExpression()
    {
        var query = new SqlInsert("TestTable")
            .Dialect(SqlServer2012Dialect.Instance)
            .SetNull("KeyField")
            .SetTo("DataField", "@p1");

        var sql = Normalize.Sql(query.ToUpsertString(["KeyField"]));

        Assert.Contains("WHERE [KeyField] IS NULL", sql, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("[KeyField] = NULL", sql, StringComparison.OrdinalIgnoreCase);
    }

    private class UnknownDialect : SqlServer2012Dialect
    {
        public override string ServerType => "Unknown";
    }
}
