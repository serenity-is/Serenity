using FirebirdSql.Data.FirebirdClient;
using System.Data.Common;
using System.Globalization;

namespace Serenity.Data;

/// <summary>
/// Writes and reads a row in real databases, whose drivers return different types for some of the columns.
/// </summary>
[Collection(SqlIntegrationCollections.Firebird)]
[Trait("tag", "sqldb")]
public class FieldTypeIntegrationTests
{
    private static ISqlDialect GetDialect(string provider) => provider switch
    {
        "SqlServer" => SqlServer2012Dialect.Instance,
        "Postgres" => PostgresDialect.Instance,
        "MySql" => MySqlDialect.Instance,
        "Oracle" => Oracle12cDialect.Instance,
        "Firebird" => FirebirdDialect.Instance,
        _ => throw new ArgumentOutOfRangeException(nameof(provider))
    };

    [Theory]
    [InlineData("SqlServer")]
    [InlineData("Postgres")]
    [InlineData("MySql")]
    [InlineData("Oracle")]
    [InlineData("Firebird")]
    public void Row_Is_Written_And_Read(string provider)
    {
        if (SqlIntegrationConnections.ShouldSkip(provider))
            return;

        var dialect = GetDialect(provider);
        // a table of Firebird can't be dropped after its records are changed, so it gets its own database
        if (provider == "Firebird")
        {
            using var main = SqlIntegrationConnections.CreateConnection(provider);
            var builder = new FbConnectionStringBuilder(main.ConnectionString) { Pooling = false };
            builder.Database = builder.Database[..(builder.Database.LastIndexOf('/') + 1)] + $"sit_ft_{Guid.NewGuid():N}.fdb";
            FbConnection.CreateDatabase(builder.ConnectionString);
            try
            {
                WriteAndRead(provider, dialect, () => new FbConnection(builder.ConnectionString), dropTable: false);
            }
            finally
            {
                FbConnection.DropDatabase(builder.ConnectionString);
            }
        }
        else
            WriteAndRead(provider, dialect, () => SqlIntegrationConnections.CreateConnection(provider), dropTable: true);
    }

    private static void WriteAndRead(string provider, ISqlDialect dialect, Func<DbConnection> createConnection, bool dropTable)
    {
        using var owner = createConnection();
        owner.Open();
        try
        {
            // of a run that was stopped
            SqlIntegrationConnections.ExecuteSql(owner, "DROP TABLE sit_field_types");
        }
        catch (DbException)
        {
        }

        var timeType = provider == "Oracle" ? "INTERVAL DAY(0) TO SECOND(0)" : "TIME";
        // as the migrations create them
        var (guidType, boolType) = provider switch
        {
            "SqlServer" => ("UNIQUEIDENTIFIER", "BIT"),
            "Postgres" => ("UUID", "BOOLEAN"),
            "MySql" => ("CHAR(36)", "TINYINT(1)"),
            "Oracle" => ("RAW(16)", "NUMBER(1,0)"),
            _ => ("CHAR(16) CHARACTER SET OCTETS", "SMALLINT")
        };
        SqlIntegrationConnections.ExecuteSql(owner,
            $"CREATE TABLE sit_field_types (id INTEGER NOT NULL, tm {timeType}, dt DATE, gd {guidType}, yes {boolType}, guid_text VARCHAR(36))");

        var oldDialect = SqlSettings.SetLocalDialect(dialect);
        var oldProvider = RowFieldsProvider.SetLocal(new DefaultRowFieldsProvider(
            new ServiceCollection().BuildServiceProvider()));
        try
        {
            using var connection = new WrappedConnection(createConnection(), dialect);
            var time = new TimeSpan(15, 6, 7);
            var guid = Guid.NewGuid();
            var guids = Enumerable.Range(0, 3).Select(_ => Guid.NewGuid()).ToArray();
            for (var i = 1; i <= 3; i++)
            {
                connection.Insert(new FieldTypeIntegrationRow { id = i, tm = time, dt = new DateOnly(2025, 1, i),
                    gd = guids[i - 1], yes = i == 2, GuidText = i == 1 ? guid : guids[i - 1] });
            }

            var fld = FieldTypeIntegrationRow.Fields;
            var row = connection.First<FieldTypeIntegrationRow>(q => q.SelectTableFields()
                .Select(fld.third).Select(fld.thirdDouble).OrderBy(fld.id));
            Assert.Equal(1, row.id);
            Assert.Equal(time, row.tm);
            Assert.Equal(new DateOnly(2025, 1, 1), row.dt);
            Assert.Equal(guid, row.GuidText);
            Assert.Equal(1.0 / 3, (double)row.third!.Value, 0.001);
            Assert.Equal(1.0 / 3, row.thirdDouble!.Value, 0.001);

            // the driver of Oracle can't get such a number as a decimal
            if (provider == "Oracle")
            {
                var oldCulture = CultureInfo.CurrentCulture;
                try
                {
                    foreach (var culture in new[] { "en-US", "tr-TR" })
                    {
                        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
                        var number = connection.First<FieldTypeIntegrationRow>(q => q
                            .Select("(12345678901234567 + 1/3)", fld.third.Name).Where(fld.id == 1));
                        Assert.Equal(12345678901234567.333333333333m, number.third);
                    }
                }
                finally
                {
                    CultureInfo.CurrentCulture = oldCulture;
                }
            }

            Assert.Equal(3, connection.First<FieldTypeIntegrationRow>(q => q.Select(fld.id).OrderBy(fld.id, desc: true)).id);
            Assert.True(connection.Exists<FieldTypeIntegrationRow>(fld.id > 1));
            Assert.False(connection.Exists<FieldTypeIntegrationRow>(fld.id > 3));
            Assert.True(connection.ExistsById<FieldTypeIntegrationRow>(2));

            connection.UpdateById(new FieldTypeIntegrationRow { id = 2, tm = new TimeSpan(1, 2, 3) });
            Assert.Equal(new TimeSpan(1, 2, 3), connection.ById<FieldTypeIntegrationRow>(2).tm);

            // as the date filter of a grid sends it
            foreach (var value in new object[] { "2025-01-02", "2025-01-02T00:00:00.000", new DateTime(2025, 1, 2) })
            {
                var criteria = new CriteriaFieldExpressionReplacer(new FieldTypeIntegrationRow(), new TransientGrantingPermissionService(), dialect: dialect)
                    .Process(new Criteria("dt") >= new ValueCriteria(value));
                Assert.Equal(2, connection.Count<FieldTypeIntegrationRow>(criteria));
            }

            // a Guid and a boolean, as values and as criteria
            Assert.Equal(guids[0], row.gd);
            Assert.False(row.yes);
            Assert.True(connection.ById<FieldTypeIntegrationRow>(2).yes);

            // a Guid that is kept as text, which must be the same text in all of them
            Assert.Equal(1, connection.Count<FieldTypeIntegrationRow>(new Criteria($"guid_text = '{guid}'")));
            Assert.Equal(guids[1], connection.ById<FieldTypeIntegrationRow>(2).GuidText);
            // Postgres has no comparison of a text and a uuid
            if (provider != "Postgres")
            {
                Assert.Equal(2, connection.Single<FieldTypeIntegrationRow>(new CriteriaFieldExpressionReplacer(
                    new FieldTypeIntegrationRow(), new TransientGrantingPermissionService(), dialect: dialect)
                    .Process(new Criteria("GuidText") == new ValueCriteria(guids[1].ToString()))).id);
            }

            // the order of the bytes must be the one of literals
            Assert.Equal(1, connection.Count<FieldTypeIntegrationRow>(new Criteria($"gd = {((Guid?)guids[1]).ToSql(dialect)}")));
            Assert.Equal(2, connection.Single<FieldTypeIntegrationRow>(new Criteria(fld.gd) == new ValueCriteria(guids[1])).id);
            Assert.Equal(2, connection.Single<FieldTypeIntegrationRow>(new Criteria(fld.yes) == new ValueCriteria(true)).id);
            Assert.Equal([2], connection.Query<int>(new SqlQuery().From(fld).Select(fld.id)
                .Where(new Criteria(fld.gd) == new ValueCriteria(guids[1]))));
            Assert.Equal([2], connection.Query<int>(new SqlQuery().From(fld).Select(fld.id)
                .Where(new Criteria(fld.yes) == new ValueCriteria(true))));

            // the other way that queries are run
            Assert.Equal([2, 3], connection.Query<int>(new SqlQuery().From(fld).Select(fld.id)
                .Where(new Criteria(fld.dt) >= new ValueCriteria(new DateOnly(2025, 1, 2))).OrderBy(fld.id)));
            Assert.Equal(2, connection.Query<int>(new SqlQuery().From(fld).Select(fld.id)
                .Where(new Criteria(fld.tm) == new ValueCriteria(new TimeOnly(15, 6, 7)))).Count());
            Assert.Equal(2, connection.Count<FieldTypeIntegrationRow>(
                new Criteria(fld.tm) == new ValueCriteria(new TimeOnly(15, 6, 7))));

            connection.UpdateById(new FieldTypeIntegrationRow { id = 3, dt = new DateOnly(2024, 2, 29) });
            Assert.Equal(new DateOnly(2024, 2, 29), connection.ById<FieldTypeIntegrationRow>(3).dt);

            var item = Assert.Single(new SqlQuery().From(fld).ListProjected(connection,
                (FieldTypeIntegrationRow r) => new { Count = Sql.Expr<int>("COUNT(*)"), Average = Sql.Expr<decimal?>("AVG(T0.id / 7.00000)") }));
            Assert.Equal(3, item.Count);
            Assert.Equal(2.0 / 7, (double)item.Average!.Value, 0.01);
        }
        finally
        {
            RowFieldsProvider.SetLocal(oldProvider);
            SqlSettings.SetLocalDialect(oldDialect);
            if (dropTable)
                SqlIntegrationConnections.ExecuteSql(owner, "DROP TABLE sit_field_types");
        }
    }
}
