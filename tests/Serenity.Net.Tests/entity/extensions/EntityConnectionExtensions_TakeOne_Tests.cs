namespace Serenity.Data;

public class EntityConnectionExtensions_TakeOne_Tests
{
    private readonly List<string> queries = [];

    private MockDbConnection Connection(ISqlDialect dialect = null) => new MockDbConnection
    {
        Dialect = dialect ?? IdNameRow.Fields.Dialect
    }.InterceptExecuteReader(args =>
    {
        queries.Add(args.CommandText);
        return new MockDbDataReader(new { ID = 1, Name = "Test" });
    });

    [Fact]
    public async Task First_And_Exists_Ask_For_One_Record()
    {
        using var connection = Connection();
        var where = IdNameRow.Fields.Name == "x";
        var token = TestContext.Current.CancellationToken;
        void edit(SqlQuery query) => query.SelectTableFields().OrderBy(IdNameRow.Fields.Name);

        connection.First<IdNameRow>(where);
        connection.TryFirst<IdNameRow>(where);
        connection.First<IdNameRow>(edit);
        connection.TryFirst<IdNameRow>(edit);
        await connection.FirstAsync<IdNameRow>(where, token);
        await connection.TryFirstAsync<IdNameRow>(where, token);
        await connection.FirstAsync<IdNameRow>(edit, token);
        await connection.TryFirstAsync<IdNameRow>(edit, token);
        connection.Exists<IdNameRow>(where);
        await connection.ExistsAsync<IdNameRow>(where, token);
        connection.ExistsById<IdNameRow>(1);
        await connection.ExistsByIdAsync<IdNameRow>(1, token);

        Assert.Equal(12, queries.Count);
        Assert.All(queries, x => Assert.Contains("TOP 1 ", x));
    }

    [Fact]
    public void First_Keeps_The_Limit_Of_The_Query()
    {
        using var connection = Connection();

        connection.TryFirst<IdNameRow>(q => q.SelectTableFields().Take(5));
        connection.TryFirst<IdNameRow>(q => q.Select(IdNameRow.Fields.ID).Union()
            .From(IdNameRow.Fields).Select(IdNameRow.Fields.ID));

        Assert.Contains("TOP 5 ", queries[0]);
        Assert.DoesNotContain("TOP", queries[1]);
    }

    [Fact]
    public void Query_Of_Another_Type_Of_Server_Is_Not_Limited()
    {
        using var connection = Connection(SqliteDialect.Instance);

        connection.TryFirst<IdNameRow>(IdNameRow.Fields.Name == "x");
        connection.Exists<IdNameRow>(IdNameRow.Fields.Name == "x");

        Assert.All(queries, x => Assert.DoesNotContain("TOP", x));
    }

    [Fact]
    public void Single_Still_Sees_A_Second_Record()
    {
        using var connection = Connection();

        connection.TrySingle<IdNameRow>(IdNameRow.Fields.Name == "x");

        Assert.DoesNotContain("TOP", Assert.Single(queries));
    }
}
