namespace Serenity.Data;

public partial class EntitySqlQueryExtensions_FromRow_Tests
{
    [Fact]
    public void FromAssignsRootAliasT0()
    {
        var query = new SqlQuery().From(new ComplexRow(), out var fields);
        query.Select(fields.ID);

        Assert.Equal(Normalize.Sql("SELECT T0.[ComplexID] AS [ID] FROM [ComplexTable] T0"),
            Normalize.Sql(query.ToString()));
    }

    [Fact]
    public void FromCanUseT0AfterCustomAliasedFirstSource()
    {
        var query = new SqlQuery().From("Anchor", new Alias("Anchor", "AnchorAlias"));

        query.From(ComplexRow.Fields, out var fields);

        Assert.Equal("T0", fields.AliasName);
    }

    [Fact]
    public void FromRecognizesLowercaseT0AsDefaultAliasWhenT0IsOccupied()
    {
        var query = new SqlQuery().From("Anchor", new Alias("Anchor", "t0"));

        query.From(ComplexRow.Fields, out var fields);

        Assert.Equal("T1", fields.AliasName);
    }

    [Fact]
    public void FromRecognizesLowercaseFieldsAliasAsT0WhenOccupied()
    {
        var query = new SqlQuery().From("Anchor", new Alias("Anchor", "T0"));

        query.From(ComplexRow.Fields.As("t0"), out var fields);

        Assert.Equal("T1", fields.AliasName);
    }

    [Fact]
    public void FromAndSubQueryFromAssignUniqueAliasesAndConfigureChild()
    {
        var query = new SqlQuery().From(ComplexRow.Fields.As("rp"), out var fields);
        query.Select(fields.ID)
            .Where(fields.ID.In(query.SubQueryFrom(ComplexRow.Fields, out var subFields).Select(subFields.ID)));

        Assert.Equal(Normalize.Sql("SELECT rp.[ComplexID] AS [ID] FROM [ComplexTable] rp WHERE (rp.[ComplexID] IN (SELECT T1.[ComplexID] AS [ID] FROM [ComplexTable] T1))"),
            Normalize.Sql(query.ToString()));
    }

    [Fact]
    public void NestedSubQueryFromContinuesAliasSequence()
    {
        var query = new SqlQuery().From(new ComplexRow(), out var fields);
        var subquery = query.SubQueryFrom(ComplexRow.Fields, out var subFields);
        var nestedQuery = subquery.SubQueryFrom(ComplexRow.Fields, out var nestedFields);
        nestedQuery.Select(nestedFields.ID);
        subquery.Select(subFields.ID)
            .Where(subFields.ID.In(nestedQuery));

        query.Select(fields.ID)
            .Where(fields.ID.In(subquery));

        Assert.Equal(Normalize.Sql("SELECT T0.[ComplexID] AS [ID] FROM [ComplexTable] T0 WHERE (T0.[ComplexID] IN (SELECT T1.[ComplexID] AS [ID] FROM [ComplexTable] T1 WHERE (T1.[ComplexID] IN (SELECT T2.[ComplexID] AS [ID] FROM [ComplexTable] T2))))"),
            Normalize.Sql(query.ToString()));
    }

    [Fact]
    public void SubQueryCanAllocateAliasBeforeRootSourceIsAdded()
    {
        var query = new SqlQuery();
        var subquery = query.SubQueryFrom(ComplexRow.Fields, out var subFields);
        subquery.Select(subFields.ID);

        query.From(new ComplexRow(), out var fields);
        query.Select(fields.ID).Where(fields.ID.In(subquery));

        Assert.Equal(Normalize.Sql("SELECT T0.[ComplexID] AS [ID] FROM [ComplexTable] T0 WHERE (T0.[ComplexID] IN (SELECT T1.[ComplexID] AS [ID] FROM [ComplexTable] T1))"),
            Normalize.Sql(query.ToString()));
    }

    [Fact]
    public void SubQueryFromUsesUniqueAliasesForSqlQuery()
    {
        AssertSubQueryFromUsesUniqueAliases(new SqlQuery());
    }

    [Fact]
    public void SubQueryFromUsesUniqueAliasesForSqlDelete()
    {
        AssertSubQueryFromUsesUniqueAliases(new SqlDelete("ComplexTable"));
    }

    [Fact]
    public void SubQueryFromUsesUniqueAliasesForSqlInsert()
    {
        AssertSubQueryFromUsesUniqueAliases(new SqlInsert("ComplexTable"));
    }

    private static readonly string?[] expectedAliases = ["T1", "T2"];

    private static void AssertSubQueryFromUsesUniqueAliases(QueryWithParams query)
    {
        var aliases = new List<string?>();

        query.SubQueryFrom(ComplexRow.Fields, out var fields1);
        aliases.Add(fields1.AliasName);
        query.SubQueryFrom(ComplexRow.Fields, out var fields2);
        aliases.Add(fields2.AliasName);

        Assert.Equal(expectedAliases, aliases);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Table_Fields_Are_Selected_With_The_Alias_Of_The_Row(bool withRowArgument)
    {
        var row = new ComplexRow();
        var query = new SqlQuery().From(row, "P");
        var sql = (withRowArgument ? query.SelectTableFields(row) : query.SelectTableFields()).ToString();

        Assert.Contains("P.[ComplexID]", sql);
        Assert.DoesNotContain("T0.", sql);
    }

    [Fact]
    public void Foreign_Fields_Are_Selected_With_The_Alias_Of_The_Row()
    {
        var sql = new SqlQuery().From(new ComplexRow(), "P").SelectNonTableFields().ToString();

        Assert.Contains("SELECT", sql);
        Assert.DoesNotContain("T0.", sql);
    }

    [Fact]
    public void Table_Fields_Keep_The_Default_Alias()
    {
        var row = new ComplexRow();
        Assert.Contains("T0.[ComplexID]", new SqlQuery().From(row).SelectTableFields().ToString());
        Assert.Contains("T0.[ComplexID]", new SqlQuery().From(ComplexRow.Fields).From(ComplexRow.Fields.As("X"))
            .SelectTableFields(row).ToString());
    }
}
