using System.Data;
using System.Data.Common;
using System.Globalization;

namespace Serenity.Data;

/// <summary>
/// Runs the queries that the dialects write in different ways on a real database.
/// </summary>
public abstract class QueryBuildingIntegrationTests_Base
{
    /// <summary>
    /// Provider name passed to <see cref="SqlIntegrationConnections.CreateConnection(string)"/>.
    /// </summary>
    protected abstract string Provider { get; }

    /// <summary>
    /// The dialects that the server supports.
    /// </summary>
    protected abstract IEnumerable<ISqlDialect> Dialects { get; }

    /// <summary>
    /// The length of a list whose values are written as literals.
    /// </summary>
    protected abstract int LongListLength { get; }

    /// <summary>
    /// A column type that keeps at least four digits of a second.
    /// </summary>
    protected virtual string DateTimeType => "TIMESTAMP";

    /// <summary>
    /// The column types that are used for booleans in the server.
    /// </summary>
    protected virtual IEnumerable<string> BooleanTypes => ["SMALLINT"];

    /// <summary>
    /// False if the tables are deleted with the database.
    /// </summary>
    protected virtual bool DropsTables => true;

    /// <summary>
    /// Creates a connection to the database of the tests.
    /// </summary>
    protected virtual DbConnection CreateConnection() => SqlIntegrationConnections.CreateConnection(Provider);

    private static readonly string[] names = ["a\\", "b\nc\n---\nd", "e'f", "x[1]", "50%", "a_b", "a-b"];

    /// <summary>
    /// Creates a table with the IDs from 1 to 30, the groups from G0 to G6, and the names above and N8 to N30.
    /// </summary>
    /// <param name="action">Called with the table and a connection for each of the dialects.</param>
    protected void Using(Action<string, WrappedConnection> action)
    {
        if (SqlIntegrationConnections.ShouldSkip(Provider))
            return;

        // the name must not need quotes, which Postgres does for the ones with upper case letters
        var table = "SIT_QB_" + Guid.NewGuid().ToString("N")[..12].ToUpperInvariant();
        if (Provider == "Postgres")
            table = table.ToLowerInvariant();
        using var owner = CreateConnection();
        owner.Open();
        SqlIntegrationConnections.ExecuteSql(owner, $"CREATE TABLE {table} (ID INTEGER NOT NULL, GRP VARCHAR(10), NAME VARCHAR(50))");
        try
        {
            var filled = false;
            foreach (var dialect in Dialects)
            {
                using var connection = new WrappedConnection(CreateConnection(), dialect);

                if (!filled)
                {
                    // the first command starts the transaction
                    using var uow = new UnitOfWork(connection, deferStart: true);
                    for (var i = 1; i <= 30; i++)
                    {
                        SqlHelper.ExecuteNonQuery(uow.Connection, $"INSERT INTO {table} (ID, GRP, NAME) VALUES ({i}, 'G{i % 7}', @p1)",
                            new Dictionary<string, object?> { ["@p1"] = i <= names.Length ? names[i - 1] : "N" + i });
                        Assert.True(uow.HasStartedTransaction);
                    }
                    uow.Commit();
                    filled = true;
                }

                action(table, connection);
            }
        }
        finally
        {
            if (DropsTables)
                SqlIntegrationConnections.ExecuteSql(owner, $"DROP TABLE {table}");
        }
    }

    /// <summary>
    /// Returns the values of the first column of a query, and the number of records if the query counts them.
    /// </summary>
    protected static (string Values, int Count) Run(SqlQuery query, IDbConnection connection)
    {
        var values = new List<string?>();
        var count = query.ForEach(connection, reader => values.Add(Convert.ToString(reader.GetValue(0), CultureInfo.InvariantCulture)));
        return (string.Join(",", values), count);
    }

    /// <summary>
    /// Creates a query of the table.
    /// </summary>
    protected static SqlQuery Query(string table, WrappedConnection connection, string column = "ID") =>
        new SqlQuery().Dialect(connection.Dialect).From(table).Select(column).OrderBy(column);

    [Fact]
    public void Pages_Of_Rows()
    {
        Using((table, connection) =>
        {
            Assert.Equal("6,7,8", Run(Query(table, connection).Skip(5).Take(3), connection).Values);
            Assert.Equal("1,2,3", Run(Query(table, connection).Take(3), connection).Values);
            Assert.Equal("29,30", Run(Query(table, connection).Skip(28), connection).Values);
        });
    }

    [Fact]
    public void Pages_Of_Distinct_Rows()
    {
        Using((table, connection) =>
        {
            Assert.Equal("G2,G3,G4", Run(Query(table, connection, "GRP").Distinct(true).Skip(2).Take(3), connection).Values);
            Assert.Equal("G0,G1,G2", Run(Query(table, connection, "GRP").Distinct(true).Take(3), connection).Values);
            Assert.Equal("G5,G6", Run(Query(table, connection, "GRP").Distinct(true).Skip(5), connection).Values);
        });
    }

    [Fact]
    public void Lists_Of_Numbers()
    {
        Using((table, connection) =>
        {
            foreach (var length in new[] { 0, 2, 1000, 1001, LongListLength })
            {
                var list = new ValueCriteria(Enumerable.Range(29, length).ToArray());
                var query = Query(table, connection).Where(new BinaryCriteria(new Criteria("ID"), CriteriaOperator.In, list));
                query.CountRecords = true;
                Assert.Equal(length == 0 ? ("", 0) : ("29,30", 2), Run(query, connection));

                query = Query(table, connection).Where(new BinaryCriteria(new Criteria("ID"), CriteriaOperator.NotIn, list)).Take(1);
                query.CountRecords = true;
                Assert.Equal(("1", length == 0 ? 30 : 28), Run(query, connection));
            }
        });
    }

    [Fact]
    public void Lists_Of_Texts()
    {
        Using((table, connection) =>
        {
            foreach (var length in new[] { names.Length, LongListLength })
            {
                var list = Enumerable.Range(0, length).Select(i => i < names.Length ? names[i] : "X" + i).ToArray();
                var query = Query(table, connection).Where(new Criteria("NAME").In(list));
                query.CountRecords = true;
                Assert.Equal(("1,2,3,4,5,6,7", 7), Run(query, connection));
            }
        });
    }

    [Theory]
    [InlineData("[1]", "4")]
    [InlineData("%", "5")]
    [InlineData("_", "6")]
    [InlineData("\\", "1")]
    [InlineData("'", "3")]
    public void Texts_That_Contain_A_Special_Character(string text, string expected)
    {
        Using((table, connection) =>
        {
            Assert.Equal(expected, Run(Query(table, connection).Where(new Criteria("NAME").Contains(text)), connection).Values);
        });
    }

    [Fact]
    public void Like_With_A_Backslash_As_The_Escape_Character()
    {
        Using((table, connection) =>
        {
            var criteria = new BinaryCriteria(new Criteria("NAME"), CriteriaOperator.Like, new ValueCriteria("50\\%"), '\\');
            Assert.Equal("5", Run(Query(table, connection).Where(criteria), connection).Values);
        });
    }

    [Fact]
    public void Like_With_A_Backslash_When_The_Dialect_Is_Not_Known()
    {
        Using((table, connection) =>
        {
            // a query without a dialect of its own, as the text of the criteria doesn't know the one of the connection
            var query = new SqlQuery();
            var criteria = new BinaryCriteria(new Criteria("NAME"), CriteriaOperator.Like, new ValueCriteria("50\\%"), '\\').ToString(query);
            Assert.Contains("ESCAPE @p", criteria);

            // the only one with the text
            var id = SqlHelper.ExecuteScalar(connection, $"SELECT SUM(ID) FROM {table} WHERE {criteria}", query.Params);
            Assert.Equal(5, Convert.ToInt32(id, CultureInfo.InvariantCulture));
        });
    }

    [Fact]
    public void Literals_With_Other_Characters_Have_The_Same_Value()
    {
        Using((table, connection) =>
        {
            foreach (var text in new[] { "a\u2019b", "\uff07x\\y", "it's \u201cok\u201d" })
            {
                var literal = connection.Dialect.QuoteUnicodeString(text);
                var from = connection.Dialect.ServerType == nameof(ServerType.Oracle) ? "DUAL" :
                    connection.Dialect.ServerType == nameof(ServerType.Firebird) ? "RDB$DATABASE" : null;
                var sql = $"SELECT {literal}" + (from is null ? "" : " FROM " + from);
                Assert.Equal(text, Convert.ToString(SqlHelper.ExecuteScalar(connection, sql), CultureInfo.InvariantCulture)!.TrimEnd());
            }
        });
    }

    [Fact]
    public void Long_Lists_With_Other_Characters()
    {
        Using((table, connection) =>
        {
            var list = Enumerable.Range(0, LongListLength).Select(i => i == 0 ? names[0] : i % 200 == 0 ? "X\u2019" + i : "X" + i).ToArray();
            Assert.Equal("1", Run(Query(table, connection).Where(new Criteria("NAME").In(list)), connection).Values);
        });
    }

    private class FlagRow : Row<FlagRow.RowFields>, IIsDeletedRow
    {
        [Column("isdeleted")]
        public bool? Isdeleted { get => fields.Isdeleted[this]; set => fields.Isdeleted[this] = value; }

        BooleanField IIsDeletedRow.IsDeletedField => fields.Isdeleted;

        public class RowFields : RowFieldsBase
        {
            public BooleanField Isdeleted = null!;
        }
    }

    [Fact]
    public void Deleted_State_In_Boolean_Columns()
    {
        Using((table, connection) =>
        {
            connection.EnsureOpen();
            foreach (var type in BooleanTypes)
            {
                var flags = table + "2";
                var yes = type == "BOOLEAN" ? "TRUE" : "1";
                var no = type == "BOOLEAN" ? "FALSE" : "0";
                SqlIntegrationConnections.ExecuteSql(connection, $"CREATE TABLE {flags} (ID INTEGER NOT NULL, ISDELETED {type})");
                try
                {
                    foreach (var values in new[] { $"1, {no}", $"2, {yes}", "3, NULL" })
                        SqlIntegrationConnections.ExecuteSql(connection, $"INSERT INTO {flags} (ID, ISDELETED) VALUES ({values})");

                    var query = new SqlQuery().Dialect(connection.Dialect).From(flags, Alias.T0).Select("ID").OrderBy("ID")
                        .Where(Serenity.Services.ServiceQueryHelper.GetNotDeletedCriteria(new FlagRow()));

                    Assert.Equal("1,3", Run(query, connection).Values);
                }
                finally
                {
                    SqlIntegrationConnections.ExecuteSql(connection, $"DROP TABLE {flags}");
                }
            }
        });
    }

    private void WithTable(string name, string columns, WrappedConnection connection, Action<string> action)
    {
        connection.EnsureOpen();
        SqlIntegrationConnections.ExecuteSql(connection, $"CREATE TABLE {name} ({columns})");
        try
        {
            action(name);
        }
        finally
        {
            if (DropsTables)
                SqlIntegrationConnections.ExecuteSql(connection, $"DROP TABLE {name}");
        }
    }

    [Fact]
    public void Updates_And_Deletes_With_A_Subquery_Of_The_Record()
    {
        Using((table, connection) => WithTable(table + "2", "id INTEGER NOT NULL, title VARCHAR(10)", connection, parent =>
            WithTable(table + "3", "id INTEGER NOT NULL, parentid INTEGER NOT NULL", connection, child =>
            {
                for (var i = 1; i <= 3; i++)
                    SqlHelper.ExecuteNonQuery(connection, $"INSERT INTO {parent} (id, title) VALUES ({i}, 'a')");
                SqlHelper.ExecuteNonQuery(connection, $"INSERT INTO {child} (id, parentid) VALUES (2, 2)");

                T addWhere<T>(T query) where T : QueryWithParams, IFilterableQuery
                {
                    query.Where(Criteria.Exists(query.CreateSubQuery<SqlQuery>().From(child, Alias.T1).Select("1")
                        .Where(new Criteria("T1.parentid") == new Criteria("T0.id"))));
                    return query;
                }

                Assert.Equal(1, addWhere(new SqlUpdate(parent).Dialect(connection.Dialect).Set("title", "b"))
                    .Execute(connection, ExpectedRows.Ignore));
                Assert.Equal("2", Run(Query(parent, connection, "id").Where(new Criteria("title") == "b"), connection).Values);

                Assert.Equal(1, addWhere(new SqlDelete(parent)).Execute(connection, ExpectedRows.Ignore));
                Assert.Equal("1,3", Run(Query(parent, connection, "id"), connection).Values);
            })));
    }

    [Fact]
    public void Insert_Or_Update()
    {
        Using((table, connection) => WithTable(table + "2",
            "id INTEGER NOT NULL PRIMARY KEY, code VARCHAR(10) UNIQUE, title VARCHAR(10)", connection, name =>
            {
                void upsert(int id, string? code, string title, string key = "id") =>
                    new SqlInsert(name).Set("id", id).Set("code", code).Set("title", title).ExecuteUpsert(connection, [key]);

                string titles() => Run(new SqlQuery().Dialect(connection.Dialect).From(name).Select("title").OrderBy("id"), connection).Values;

                upsert(1, "A", "a");
                upsert(2, "B", "b");
                upsert(1, "A", "c");
                Assert.Equal("c,b", titles());

                // another record has the code
                Assert.ThrowsAny<DbException>(() => upsert(3, "A", "d"));
                Assert.Equal("c,b", titles());

                upsert(4, null, "e", key: "code");
                upsert(4, null, "f", key: "code");
                Assert.Equal("c,b,f", titles());
            }));
    }

    [Fact]
    public void Unions_With_Limited_Parts()
    {
        Using((table, connection) =>
        {
            string run(SqlQuery query) => string.Join(",", Run(query, connection).Values.Split(',').Select(int.Parse).Order());

            Assert.Equal("1,29,30", run(Query(table, connection).Where(new Criteria("ID") == 1)
                .Union(SqlUnionType.UnionAll).From(table).Select("ID").Where(new Criteria("ID") > 28)));

            Assert.Equal("1,2,30", run(Query(table, connection).Take(2)
                .Union(SqlUnionType.UnionAll).From(table).Select("ID").Where(new Criteria("ID") == 30)));

            Assert.Equal("4,5,29,30", run(Query(table, connection).Skip(3).Take(2)
                .Union(SqlUnionType.UnionAll).From(table).Select("ID").OrderBy("ID", desc: true).Take(1)
                .Union(SqlUnionType.UnionAll).From(table).Select("ID").Where(new Criteria("ID") == 29)));
        });
    }

    private sealed class AliasWithJoin : Alias, IHaveJoins
    {
        public AliasWithJoin(string table) : base(table, "T0")
        {
            Joins = new Dictionary<string, Join>();
            new LeftJoin(Joins, table, "j", new Criteria("j.ID") == new Criteria("T0.ID + 1"));
        }

        public IDictionary<string, Join> Joins { get; }
    }

    [Fact]
    public void Pages_By_Key()
    {
        Using((table, connection) =>
        {
            SqlQuery query(string? key)
            {
                var query = new SqlQuery().Dialect(connection.Dialect).From(new AliasWithJoin(table))
                    .Select("T0.ID").Select("j.GRP").Where(new Criteria("T0.ID") > 2)
                    .OrderBy("j.GRP").OrderBy("T0.ID", desc: true).PageByKey(key);
                query.CountRecords = true;
                return query;
            }

            for (var skip = 0; skip < 30; skip += 4)
            {
                var expected = Run(query(null).Skip(skip).Take(4), connection);
                Assert.Equal(28, expected.Count);
                Assert.Equal(expected, Run(query("T0.ID").Skip(skip).Take(4), connection));
            }

            if (Provider is not ("Oracle" or "Firebird") && connection.Dialect.CanUseOffsetFetch)
                Assert.Contains("T0.ID IN (", query("T0.ID").Skip(4).Take(4).ToString());
        });
    }

    [Fact]
    public void Paged_Subqueries()
    {
        Using((table, connection) =>
        {
            Assert.Equal("3,4,5", Run(new SqlQuery().Dialect(connection.Dialect)
                .From(new SqlQuery().Dialect(connection.Dialect).From(table).Select("ID").OrderBy("ID").Skip(2).Take(3), new Alias("p"))
                .Select("p.ID").OrderBy("p.ID"), connection).Values);

            // MySQL doesn't have it
            if (Provider == "MySql")
                return;

            var query = Query(table, connection);
            query.Where(new Criteria("ID").In(query.SubQuery().From(table).Select("ID").OrderBy("ID").Skip(2).Take(3)));
            Assert.Equal("3,4,5", Run(query, connection).Values);
        });
    }

    [Fact]
    public void Dates_With_Fractions_Of_A_Millisecond()
    {
        Using((table, connection) =>
        {
            // these only write milliseconds
            if (Provider == "Oracle" || connection.Dialect.GetType() == typeof(SqlServer2005Dialect))
                return;

            WithTable(table + "2", $"d {DateTimeType}", connection, name =>
            {
                var date = new DateTime(2025, 1, 2, 3, 4, 5).AddTicks(1234000);
                SqlHelper.ExecuteNonQuery(connection, $"INSERT INTO {name} (d) VALUES ({date.ToSql(connection.Dialect)})");
                Assert.Equal(date, Convert.ToDateTime(SqlHelper.ExecuteScalar(connection, $"SELECT d FROM {name}"), CultureInfo.InvariantCulture));
                Assert.Equal(1, Convert.ToInt32(SqlHelper.ExecuteScalar(connection,
                    $"SELECT COUNT(*) FROM {name} WHERE d = {date.ToSql(connection.Dialect)}"), CultureInfo.InvariantCulture));
            });
        });
    }
}
