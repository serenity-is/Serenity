namespace Serenity.Data;

public class SqlQuery_AutoAliasTests
{
    [TableName("AaMains")]
    [LeftJoin("T1", "AaJoined", "T1.[ID] = T0.[ID]")]
    private class AaMainRow : Row<AaMainRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? ID { get => fields.ID[this]; set => fields.ID[this] = value; }

        [Expression("T1.[Name]")]
        public string? JoinedName { get => fields.JoinedName[this]; set => fields.JoinedName[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field ID = null!;
            public StringField JoinedName = null!;
        }
    }

    [Fact]
    public void WithoutPrefix_Gives_T_Aliases_Skipping_Registered_And_HandedOut_Ones()
    {
        var query = new SqlQuery()
            .From("A", Alias.T0)
            .From("B", Alias.T1);

        Assert.Equal("T2", query.AutoAlias());
        Assert.Equal("T3", query.AutoAlias());
    }

    [Fact]
    public void WithPrefix_Gives_X_Aliases_Numbered_From_Two_After_The_First()
    {
        var query = new SqlQuery();

        Assert.Equal("x__ls", query.AutoAlias("ls"));
        Assert.Equal("x__ls2", query.AutoAlias("ls"));
        Assert.Equal("x__ls3", query.AutoAlias("ls"));
        Assert.Equal("x__local", query.AutoAlias("local"));
        Assert.Equal("T1", query.AutoAlias());
    }

    [Fact]
    public void WithPrefix_Skips_Registered_Alias()
    {
        var query = new SqlQuery().From("A", new Alias("x__ls"));

        Assert.Equal("x__ls2", query.AutoAlias("ls"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("Ls")]
    [InlineData("ls1")]
    [InlineData("l-s")]
    [InlineData("l s")]
    [InlineData("l.s")]
    public void Throws_For_Invalid_Prefix(string prefix)
    {
        Assert.Throws<ArgumentException>(() => new SqlQuery().AutoAlias(prefix));
    }

    [Fact]
    public void SubQuery_Uses_The_Aliases_Of_The_Root_Query()
    {
        var query = new SqlQuery();
        var sub = query.SubQuery();

        Assert.Equal("x__ls", sub.AutoAlias("ls"));
        Assert.Equal("x__ls2", query.AutoAlias("ls"));
        Assert.Equal("x__ls3", sub.SubQuery().AutoAlias("ls"));
    }

    [Fact]
    public void Skips_Joins_Declared_By_A_Source()
    {
        var query = new SqlQuery().From(new AaMainRow());

        Assert.Equal("T2", query.AutoAlias());
    }

    [Fact]
    public void Clone_Keeps_Declared_Joins_And_HandedOut_Aliases()
    {
        var query = new SqlQuery().From(new AaMainRow());
        Assert.Equal("x__ls", query.AutoAlias("ls"));

        var clone = query.Clone();

        Assert.Equal("T2", clone.AutoAlias());
        Assert.Equal("x__ls2", clone.AutoAlias("ls"));
    }

    [Fact]
    public void Throws_When_Query_Is_Frozen()
    {
        var query = new SqlQuery().Select("1").From("A", Alias.T0);
        ((IQueryWithParams)query).Freeze();

        Assert.Throws<InvalidOperationException>(() => query.AutoAlias());
    }

    [Fact]
    public void EnsureJoin_Throws_When_A_Declared_Join_Has_The_Name_Of_An_Auto_Alias()
    {
        // the auto alias T1 is handed out before the source declaring a join named T1 is added
        var query = new SqlQuery();
        query.From("X", new Alias(query.AutoAlias()));
        var row = new AaMainRow();
        query.From(row);

        var exception = Assert.Throws<InvalidOperationException>(() =>
            query.Select(row.GetFields().JoinedName));
        Assert.Contains("'T1'", exception.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void EnsureJoin_Adds_Declared_Join_After_Auto_Aliases()
    {
        var row = new AaMainRow();
        var query = new SqlQuery().From(row);
        query.Where(Criteria.Exists(query.SubQuery()
            .From("Links", new Alias(query.AutoAlias("ls")))
            .Select("1")
            .ToString()));

        query.Select(row.GetFields().JoinedName);

        var sql = Normalize.Sql(query.ToString());
        Assert.Contains("LEFT JOIN [AaJoined] T1 ON (T1.[ID] = T0.[ID])", sql, StringComparison.Ordinal);
        Assert.Contains("EXISTS (SELECT 1 FROM [Links] x__ls)", sql, StringComparison.Ordinal);
    }
}
