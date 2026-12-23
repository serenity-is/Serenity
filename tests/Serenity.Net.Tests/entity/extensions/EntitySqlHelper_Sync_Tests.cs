namespace Serenity.Data;

public class EntitySqlHelper_Sync_Tests
{
    private static SqlQuery CityQuery(CityRow row) => new SqlQuery().From(row).SelectTableFields();

    [Fact]
    public void GetFirst_Loads_Row()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 }));

        Assert.True(CityQuery(row).GetFirst(connection));
        Assert.Equal(1, row.CityId);
        Assert.Equal("A", row.CityName);
    }

    [Fact]
    public void GetFirst_Returns_False_When_No_Rows()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(_ => new MockDbDataReader());

        Assert.False(CityQuery(row).GetFirst(connection));
    }

    [Fact]
    public void GetSingle_Loads_Row()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 }));

        Assert.True(CityQuery(row).GetSingle(connection));
        Assert.Equal("A", row.CityName);
    }

    [Fact]
    public void GetSingle_Returns_False_When_No_Rows()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(_ => new MockDbDataReader());

        Assert.False(CityQuery(row).GetSingle(connection));
    }

    [Fact]
    public void GetSingle_Throws_When_Multiple_Rows()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 },
                new { CityId = 2, CityName = "B", CountryId = 3 }));

        Assert.Throws<InvalidOperationException>(() => CityQuery(row).GetSingle(connection));
    }

    [Fact]
    public async Task GetFirstAsync_And_GetSingleAsync_Load_Rows()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 }));
        var token = TestContext.Current.CancellationToken;

        Assert.True(await CityQuery(row).GetFirstAsync(connection, cancellationToken: token));
        Assert.True(await CityQuery(row).GetSingleAsync(connection, cancellationToken: token));
    }

    [Fact]
    public void ForEach_Invokes_Callback_Per_Row()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 },
                new { CityId = 2, CityName = "B", CountryId = 3 }));

        var seen = new List<string>();
        var count = CityQuery(row).ForEach(connection, () => seen.Add(row.CityName));

        Assert.Equal(0, count);
        Assert.Equal(["A", "B"], seen);
    }

    [Fact]
    public void ForEach_NonMultipleResultsets_Without_Count()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection { Dialect = MySqlDialect.Instance }
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 }));

        var seen = new List<string>();
        var count = CityQuery(row).ForEach(connection, () => seen.Add(row.CityName));

        Assert.Equal(0, count);
        Assert.Equal(["A"], seen);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ForEach_Does_Not_Look_For_The_Count_Query_In_The_Text(bool async)
    {
        var row = new CityRow();
        using var connection = new MockDbConnection { Dialect = MySqlDialect.Instance }
            .InterceptExecuteReader(args => args.ToMockReader(new { CityId = 1, CityName = "A", CountryId = 2 }))
            .InterceptExecuteScalar(_ => 42);

        var query = CityQuery(row).Dialect(MySqlDialect.Instance).Where("CityName <> 'a\n---\nb'");
        query.CountRecords = true;

        var count = async ? await query.ForEachAsync(connection, () => { }, cancellationToken: TestContext.Current.CancellationToken) :
            query.ForEach(connection, () => { });

        Assert.Equal(42, count);
        var sql = Assert.Single(connection.ExecuteReaderCalls).CommandText;
        var countSql = Assert.Single(connection.ExecuteScalarCalls).CommandText;
        Assert.StartsWith("SELECT", sql.Trim());
        Assert.DoesNotContain("count(*)", sql, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("'a\n---\nb'", sql);
        Assert.StartsWith("SELECT count(*)", countSql.Trim(), StringComparison.OrdinalIgnoreCase);
        Assert.Contains("'a\n---\nb'", countSql);
    }

    private sealed class CustomTextDialect : PostgresDialect, ISqlQueryToString
    {
        public string ToString(ISqlQuery sqlQuery, out string? countQuery)
        {
            countQuery = sqlQuery.CountRecords ? "CUSTOM\n---\nCOUNT" : null;
            return "CUSTOM\n---\nTEXT";
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ForEach_Uses_Both_Queries_Of_A_Custom_Dialect(bool async)
    {
        using var connection = new MockDbConnection { Dialect = new CustomTextDialect() }
            .InterceptExecuteReader(args => args.ToMockReader(new { CityId = 1, CityName = "A", CountryId = 2 }))
            .InterceptExecuteScalar(_ => 42);

        var query = CityQuery(new CityRow()).Dialect(connection.Dialect);
        query.CountRecords = true;

        Assert.Equal(42, async ? await query.ForEachAsync(connection, () => { }, cancellationToken: TestContext.Current.CancellationToken) :
            query.ForEach(connection, () => { }));
        Assert.Equal("CUSTOM\n---\nTEXT", Assert.Single(connection.ExecuteReaderCalls).CommandText);
        Assert.Equal("CUSTOM\n---\nCOUNT", Assert.Single(connection.ExecuteScalarCalls).CommandText);
    }

    [Fact]
    public void ForEach_Counts_When_The_Query_Does_Not_Have_The_Dialect_Of_The_Connection()
    {
        using var connection = new MockDbConnection { Dialect = MySqlDialect.Instance }
            .InterceptExecuteReader(args => args.ToMockReader(new { CityId = 1, CityName = "A", CountryId = 2 }))
            .InterceptExecuteScalar(_ => 42);

        var query = CityQuery(new CityRow()).Dialect(SqlServer2012Dialect.Instance);
        query.CountRecords = true;

        Assert.Equal(42, query.ForEach(connection, () => { }));
        Assert.DoesNotContain("count(*)", Assert.Single(connection.ExecuteReaderCalls).CommandText, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void ForEach_NonMultipleResultsets_With_Count()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection { Dialect = MySqlDialect.Instance }
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 }))
            .InterceptExecuteScalar(_ => 42);

        var query = CityQuery(row).Dialect(MySqlDialect.Instance);
        query.CountRecords = true;
        query.SetParam("@p1", 1);
        query.SetParam("@p2", 3);
        var parameters = new Dictionary<string, object?> { ["@p1"] = 2 };

        var seen = new List<string>();
        var count = query.ForEach(connection, () => seen.Add(row.CityName), parameters);

        Assert.Equal(42, count);
        Assert.Equal(["A"], seen);
        var scalarCall = Assert.Single(connection.ExecuteScalarCalls);
        var readerCall = Assert.Single(connection.ExecuteReaderCalls);
        Assert.Equal(2, scalarCall.Parameters!["@p1"]);
        Assert.Equal(3, scalarCall.Parameters["@p2"]);
        Assert.Equal(2, readerCall.Parameters!["@p1"]);
        Assert.Equal(3, readerCall.Parameters["@p2"]);
        Assert.Equal(1, query.Params!["@p1"]);
        Assert.Single(parameters);
    }

    [Fact]
    public void List_Returns_Cloned_Rows()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 },
                new { CityId = 2, CityName = "B", CountryId = 3 }));

        var list = EntitySqlHelper.List<CityRow>(CityQuery(row), connection);

        Assert.Equal(2, list.Count);
        Assert.Equal("A", list[0].CityName);
        Assert.NotSame(row, list[0]);
    }

    [Fact]
    public void List_Throws_When_No_LoaderRow()
    {
        using var connection = new MockDbConnection();
        var ex = Assert.Throws<InvalidOperationException>(() => EntitySqlHelper.List<CityRow>(new SqlQuery(), connection));
        Assert.Contains("INTO row", ex.Message);
    }

    [Fact]
    public void GetFromReader_Wraps_Conversion_Error()
    {
        var row = new CityRow();
        using var reader = new MockDbDataReader(new { CityId = "not-an-int", CityName = "A", CountryId = 2 });

        var ex = Assert.Throws<InvalidOperationException>(() => CityQuery(row).GetFromReader(reader));
        Assert.Contains("CityId", ex.Message);
    }

    [Fact]
    public async Task ListAsync_Returns_Cloned_Rows()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 }));

        var list = await CityQuery(row).ListAsync<CityRow>(connection, null,
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Single(list);
    }

    [Fact]
    public async Task ForEachAsync_NonMultipleResultsets_With_Count()
    {
        var row = new CityRow();
        using var connection = new MockDbConnection { Dialect = MySqlDialect.Instance }
            .InterceptExecuteReader(args => args.ToMockReader(
                new { CityId = 1, CityName = "A", CountryId = 2 }))
            .InterceptExecuteScalar(_ => 42);

        var query = CityQuery(row).Dialect(MySqlDialect.Instance);
        query.CountRecords = true;

        var seen = new List<string>();
        var count = await query.ForEachAsync(connection, () => seen.Add(row.CityName),
            cancellationToken: TestContext.Current.CancellationToken);

        Assert.Equal(42, count);
    }

    [Fact]
    public void GetFromReader_Skips_Invalid_Into_Entries()
    {
        var row = new CityRow();
        var query = CityQuery(row);
        using var reader = new MockDbDataReader(new { CityId = 1 });

        query.GetFromReader(reader, []);
        query.GetFromReader(reader, [new()]);
    }

    [Fact]
    public void GetFromReader_Uses_DictionaryData_For_Unmatched_Columns()
    {
        var city = new CityRow();
        var other = new IdNameRow();
        using var reader = new MockDbDataReader(
            new { CityId = 1, CityName = (string?)null, CountryId = 2 });
        Assert.True(reader.Read());

        CityQuery(city).GetFromReader(reader, [other]);

        Assert.Equal(1, ((IRow)other).GetDictionaryData("CityId"));
        Assert.Null(((IRow)other).GetDictionaryData("CityName"));
    }

    [Fact]
    public void GetFromReader_Wraps_Named_Field_Conversion_Error()
    {
        var city = new CityRow();
        var other = new OtherCityRow();
        using var reader = new MockDbDataReader(
            new { CityId = "not-an-int", CityName = "A", CountryId = 2 });
        Assert.True(reader.Read());

        var ex = Assert.Throws<InvalidOperationException>(() =>
            CityQuery(city).GetFromReader(reader, [other]));
        Assert.Contains("CityId", ex.Message);
    }
}

[TableName("OtherCities")]
public class OtherCityRow : Row<OtherCityRow.RowFields>, IIdRow
{
    [IdProperty]
    public int? CityId { get => fields.CityId[this]; set => fields.CityId[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field CityId = null!;
    }
}
