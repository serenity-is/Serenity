namespace Serenity.Data;

public class ServerVersionTests
{
    [Theory]
    [InlineData("8.0.36", "8.0.36")]
    [InlineData("8", "8.0")]
    [InlineData(" 16.00.1000 ", "16.0.1000")]
    [InlineData("WI-V3.0.10.33601 Firebird 3.0", "3.0.10.33601")]
    [InlineData("5.5.5-10.6.12-MariaDB", "10.6.12")]
    [InlineData("10.6.12-MariaDB-log", "10.6.12")]
    [InlineData("PostgreSQL 16.2 on x86_64", "16.2")]
    public void Parser_Reads_The_Version_In_A_Text(string text, string expected)
    {
        Assert.Equal(Version.Parse(expected), ServerVersionParser.Parse(text));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("unknown")]
    public void Parser_Returns_Null_Without_A_Version(string? text)
    {
        Assert.Null(ServerVersionParser.Parse(text));
    }

    [Fact]
    public void Parser_Tells_Auto()
    {
        Assert.True(ServerVersionParser.IsAuto(" Auto "));
        Assert.False(ServerVersionParser.IsAuto("8.0"));
        Assert.False(ServerVersionParser.IsAuto(null));
    }

    public static TheoryData<ISqlDialect, string, string> RowNumberVersions => new()
    {
        { MySqlDialect.Instance, "5.7", "8.0" },
        { PostgresDialect.Instance, "8.3", "8.4" },
        { SqliteDialect.Instance, "3.24.9", "3.25" },
        { FirebirdDialect.Instance, "2.5.9", "3.0" }
    };

    [Theory]
    [MemberData(nameof(RowNumberVersions))]
    public void A_Dialect_Can_Use_RowNumber_Only_From_A_Version(ISqlDialect dialect, string before, string from)
    {
        Assert.Null(dialect.ServerVersion);
        Assert.False(dialect.CanUseRowNumber);
        Assert.False(dialect.WithServerVersion(Version.Parse(before)).CanUseRowNumber);

        var versioned = dialect.WithServerVersion(Version.Parse(from));
        Assert.True(versioned.CanUseRowNumber);
        Assert.Equal(Version.Parse(from), versioned.ServerVersion);
        Assert.IsType(dialect.GetType(), versioned);
        // the shared instance is not changed
        Assert.Null(dialect.ServerVersion);
    }

    [Fact]
    public void The_Dialects_That_Always_Could_Still_Can()
    {
        Assert.True(SqlServer2012Dialect.Instance.CanUseRowNumber);
        Assert.True(OracleDialect.Instance.CanUseRowNumber);
        var versioned = SqlServer2012Dialect.Instance.WithServerVersion(new Version(16, 0));
        Assert.IsType<SqlServer2012Dialect>(versioned);
        Assert.True(versioned.CanUseRowNumber);
        Assert.True(versioned.CanUseOffsetFetch);
        Assert.False(SqlServer2000Dialect.Instance.WithServerVersion(new Version(8, 0)).CanUseRowNumber);
    }

    [Fact]
    public void A_Version_Keeps_The_Comparer_And_The_Other_Way_Around()
    {
        var comparer = StringComparer.Ordinal;
        var dialect = MySqlDialect.Instance.WithComparer(comparer).WithServerVersion(new Version(8, 0));
        Assert.Same(comparer, dialect.Comparer);
        Assert.Equal(new Version(8, 0), dialect.WithComparer(StringComparer.OrdinalIgnoreCase).ServerVersion);
    }

    [Fact]
    public void Paging_Of_A_Versioned_Dialect_Stays_The_Same()
    {
        foreach (var dialect in new[] { MySqlDialect.Instance, PostgresDialect.Instance, SqliteDialect.Instance, FirebirdDialect.Instance })
        {
            string sql(ISqlDialect d) => new SqlQuery().Dialect(d).From("T").Select("A").OrderBy("A").Skip(10).Take(5).ToString();
            Assert.Equal(sql(dialect), sql(dialect.WithServerVersion(new Version(99, 0))));
        }
    }
}
