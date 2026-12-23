namespace Serenity.Data;

public class ValueCriteriaInlineTests
{
    private enum TestEnum
    {
        A = 1, B, C, D, E, F, G, H, I, J, K
    }

    private enum LargeUlongEnum : ulong
    {
        First = ulong.MaxValue
    }

    private static object[] LongList => [.. Enumerable.Range(1, 11).Cast<object>()];

    private static void UseNearlyExhaustedSqlServerBudget(SqlQuery query)
    {
        for (int i = 0; i < 1590; i++)
            query.AddParam("@existing" + i, i);
    }

    [Fact]
    public void ToString_TenValues_UsesParams()
    {
        var query = new SqlQuery();
        var criteria = new ValueCriteria(Enumerable.Range(1, 10).Cast<object>().ToArray());

        var result = criteria.ToString(query);

        Assert.Equal("(@p1,@p2,@p3,@p4,@p5,@p6,@p7,@p8,@p9,@p10)", result);
        Assert.NotEmpty(query.Params);
    }

    [Fact]
    public void ToString_MoreThanTenIntegers_InlinesValues()
    {
        var query = new SqlQuery();
        UseNearlyExhaustedSqlServerBudget(query);
        var criteria = new ValueCriteria(LongList);

        Assert.Equal("(1,2,3,4,5,6,7,8,9,10,11)", criteria.ToString(query));
        Assert.Equal(1590, query.Params.Count);
    }

    [Theory]
    [InlineData(typeof(PostgresDialect))]
    [InlineData(typeof(MySqlDialect))]
    public void ToString_MoreThanTenIntegers_StaysParameterized_On_LargeBudget_Dialects(Type dialectType)
    {
        var query = new SqlQuery().Dialect((ISqlDialect)Activator.CreateInstance(dialectType)!);
        var criteria = new ValueCriteria(LongList);

        Assert.Equal("(@p1,@p2,@p3,@p4,@p5,@p6,@p7,@p8,@p9,@p10,@p11)", criteria.ToString(query));
        Assert.Equal(11, query.Params.Count);
    }

    [Fact]
    public void ToString_MoreThanTenLongs_InlinesValues()
    {
        var query = new SqlQuery();
        UseNearlyExhaustedSqlServerBudget(query);
        var criteria = new ValueCriteria(Enumerable.Range(1, 11).Select(i => (long)i).Cast<object>().ToArray());

        Assert.Equal("(1,2,3,4,5,6,7,8,9,10,11)", criteria.ToString(query));
        Assert.Equal(1590, query.Params.Count);
    }

    [Theory]
    [InlineData(typeof(byte))]
    [InlineData(typeof(sbyte))]
    [InlineData(typeof(short))]
    [InlineData(typeof(ushort))]
    [InlineData(typeof(uint))]
    [InlineData(typeof(ulong))]
    public void ToString_MoreThanTenPrimitiveIntTypes_InlinesValues(Type type)
    {
        var query = new SqlQuery();
        UseNearlyExhaustedSqlServerBudget(query);

        object list = type.Name switch
        {
            "Byte" => Enumerable.Range(1, 11).Select(i => (byte)i).Cast<object>().ToArray(),
            "SByte" => [.. Enumerable.Range(1, 11).Select(i => (sbyte)i).Cast<object>()],
            "Int16" => [.. Enumerable.Range(1, 11).Select(i => (short)i).Cast<object>()],
            "UInt16" => [.. Enumerable.Range(1, 11).Select(i => (ushort)i).Cast<object>()],
            "UInt32" => [.. Enumerable.Range(1, 11).Select(i => (uint)i).Cast<object>()],
            _ => [.. Enumerable.Range(1, 11).Select(i => (ulong)i).Cast<object>()]
        };

        Assert.Equal("(1,2,3,4,5,6,7,8,9,10,11)", new ValueCriteria(list).ToString(query));
        Assert.Equal(1590, query.Params.Count);
    }

    [Fact]
    public void ToString_LargeUlong_DoesNotOverflow()
    {
        var query = new SqlQuery();
        UseNearlyExhaustedSqlServerBudget(query);
        var values = Enumerable.Repeat(ulong.MaxValue, 11).Cast<object>().ToArray();

        Assert.Equal("(" + string.Join(",", Enumerable.Repeat("18446744073709551615", 11)) + ")",
            new ValueCriteria(values).ToString(query));
        Assert.Equal(1590, query.Params.Count);
    }

    [Fact]
    public void ToString_MoreThanTenEnums_InlinesConvertedValues()
    {
        var query = new SqlQuery();
        UseNearlyExhaustedSqlServerBudget(query);
        var criteria = new ValueCriteria(Enum.GetValues<TestEnum>().Cast<object>().ToArray());

        Assert.Equal("(1,2,3,4,5,6,7,8,9,10,11)", criteria.ToString(query));
        Assert.Equal(1590, query.Params.Count);
    }

    [Fact]
    public void ToString_MoreThanTenUlongBackedEnums_DoesNotOverflow()
    {
        var query = new SqlQuery();
        UseNearlyExhaustedSqlServerBudget(query);
        var values = Enumerable.Repeat((object)LargeUlongEnum.First, 11).ToArray();
        var literal = "18446744073709551615";

        Assert.Equal("(" + string.Join(",", Enumerable.Repeat(literal, 11)) + ")",
            new ValueCriteria(values).ToString(query));
        Assert.Equal(1590, query.Params.Count);
    }

    [Fact]
    public void ToString_MoreThanTenStrings_InlinesLiterals_On_SqlServer()
    {
        var query = new SqlQuery();
        UseNearlyExhaustedSqlServerBudget(query);
        var values = Enumerable.Range(1, 11).Select(i => "v" + i).Cast<object>().ToArray();

        var result = new ValueCriteria(values).ToString(query);

        Assert.StartsWith("(N'v1',", result);
        Assert.EndsWith(")", result);
        Assert.DoesNotContain("@p", result);
        Assert.Equal(1590, query.Params.Count);
    }

    [Fact]
    public void ToString_MixedList_StaysParameterized_While_Budget_Allows()
    {
        var query = new SqlQuery();
        var values = new List<object>();
        for (int i = 1; i <= 6; i++)
            values.Add(i);
        values.Add(null);
        values.Add("s1");
        values.Add('c');
        values.Add(DateTime.MaxValue);
        values.Add(7.5);

        var result = new ValueCriteria(values.ToArray()).ToString(query);

        Assert.StartsWith("(", result);
        Assert.EndsWith(")", result);
        // Safe literal types remain parameterized while there is budget.
        Assert.Contains("@p8", result);
        int paramCount = query.Params.Count;
        Assert.Equal(11, paramCount);
    }

    [Fact]
    public void ToString_MixedValues_LessThanTen_UsesParamsForAllExceptEnumInlineOnlyOverTen()
    {
        var query = new SqlQuery();
        var criteria = new ValueCriteria(new object[] { 1, 2, 3 });

        Assert.Equal("(@p1,@p2,@p3)", criteria.ToString(query));
        Assert.Equal(3, query.Params.Count);
    }

    [Theory]
    [InlineData(typeof(PostgresDialect))]
    [InlineData(typeof(MySqlDialect))]
    public void ToString_InlinesSafeValues_When_ReservedParameterBudget_Is_Exceeded(Type dialectType)
    {
        var query = new SqlQuery().Dialect((ISqlDialect)Activator.CreateInstance(dialectType)!);
        for (int i = 0; i < 65025; i++)
            query.AddParam("@existing" + i, i);
        var values = Enumerable.Range(1, 11).Cast<object>().ToArray();

        Assert.Equal("(1,2,3,4,5,6,7,8,9,10,11)", new ValueCriteria(values).ToString(query));
        Assert.Equal(65025, query.Params.Count);
    }

    [Fact]
    public void ToString_InlinesStringAndGuidLists_When_ReservedBudget_Is_Exceeded()
    {
        var query = new SqlQuery().Dialect(PostgresDialect.Instance);
        for (int i = 0; i < 65025; i++)
            query.AddParam("@existing" + i, i);
        var strings = Enumerable.Range(1, 11).Select(i => "v" + i).ToArray();
        var guids = Enumerable.Range(1, 11).Select(i => new Guid(i, 0, 0, new byte[8])).ToArray();

        Assert.StartsWith("('v1','v2'", new ValueCriteria(strings).ToString(query));
        Assert.StartsWith("('" + guids[0].ToString("D") + "'", new ValueCriteria(guids).ToString(query));
        Assert.Equal(65025, query.Params.Count);
    }

    [Fact]
    public void ToString_Oracle_InlinesLists_Over_1000_Values()
    {
        var query = new SqlQuery().Dialect(OracleDialect.Instance);
        var values = Enumerable.Range(1, 1001).Cast<object>().ToArray();

        var result = new ValueCriteria(values).ToString(query);

        Assert.StartsWith("(1,2,3,", result);
        Assert.EndsWith(",1001)", result);
        Assert.Null(query.Params);
    }

    [Theory]
    [InlineData(CriteriaOperator.In, " OR ", " IN ")]
    [InlineData(CriteriaOperator.NotIn, " AND ", " NOT IN ")]
    public void Oracle_Lists_Over_1000_Values_Are_Written_In_Parts(CriteriaOperator op, string join, string inText)
    {
        var query = new SqlQuery().Dialect(OracleDialect.Instance);
        var criteria = new BinaryCriteria(new Criteria("x"), op, new ValueCriteria(Enumerable.Range(1, 2001).ToArray()));

        var result = criteria.ToString(query);

        Assert.StartsWith($"(x{inText}(1,2,3,", result);
        Assert.Contains($",999,1000){join}x{inText}(1001,1002,", result);
        Assert.EndsWith($",2000){join}x{inText}(2001))", result);
        Assert.Null(query.Params);
    }

    [Fact]
    public void Oracle_Lists_Of_1000_Values_Are_Written_As_One()
    {
        var query = new SqlQuery().Dialect(OracleDialect.Instance);

        var result = new Criteria("x").In(Enumerable.Range(1, 1000).ToArray()).ToString(query);

        Assert.DoesNotContain(" OR ", result);
        Assert.Equal(1000, query.Params!.Count);
    }

    [Fact]
    public void Empty_Lists_Are_Written_As_A_Constant_Condition()
    {
        var query = new SqlQuery();

        Assert.Equal("(0=1)", new BinaryCriteria(new Criteria("x"), CriteriaOperator.In, new ValueCriteria(Array.Empty<int>())).ToString(query));
        Assert.Equal("(1=1)", new BinaryCriteria(new Criteria("x"), CriteriaOperator.NotIn, new ValueCriteria(Array.Empty<int>())).ToString(query));
    }

    [Theory]
    [InlineData("a\nb")]
    [InlineData("a\rb")]
    public void Strings_With_A_Line_Break_Stay_Parameters_Without_Multiple_Resultsets(string text)
    {
        var values = Enumerable.Repeat("a", 65100).ToArray();
        values[1] = text;

        var query = new SqlQuery().Dialect(MySqlDialect.Instance);
        Assert.StartsWith("('a',@p1,'a',", new ValueCriteria(values).ToString(query));
        Assert.Equal(text, Assert.Single(query.Params!).Value);
    }

    [Fact]
    public void Strings_With_A_Backslash_Stay_Parameters_When_The_Dialect_Is_Not_Set()
    {
        var values = Enumerable.Repeat("a", 2100).ToArray();
        values[1] = "a\\b";

        var query = new SqlQuery();
        Assert.Equal("(@p1)", new ValueCriteria(new[] { "a\\b" }).ToString(query));
        query = new SqlQuery();
        if (query.Dialect().ServerType == nameof(ServerType.SqlServer))
        {
            Assert.Contains("a',@p1,", new ValueCriteria(values).ToString(query));
            Assert.Equal("a\\b", Assert.Single(query.Params!).Value);
        }

        query = new SqlQuery().Dialect(SqlServer2012Dialect.Instance);
        Assert.Contains("a',N'a\\b',N'a'", new ValueCriteria(values).ToString(query));
    }

    // Note: above cases cover long / lazy lists and their supported literal types.

    [Fact]
    public void ToString_Long_String_List_Cannot_End_Its_String_With_A_Backslash_On_MySql()
    {
        var query = new SqlQuery().Dialect(MySqlDialect.Instance);
        var values = Enumerable.Repeat<object>("a", 65100).ToArray();
        values[0] = "\\') OR 1=1 -- ";

        var result = new ValueCriteria(values).ToString(query);

        Assert.StartsWith("('\\\\'') OR 1=1 -- ','a',", result);
    }
}
