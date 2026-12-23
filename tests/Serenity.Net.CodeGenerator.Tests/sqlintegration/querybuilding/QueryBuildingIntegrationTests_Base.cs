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
    /// The column types that are used for booleans in the server.
    /// </summary>
    protected virtual IEnumerable<string> BooleanTypes => ["SMALLINT"];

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
}
