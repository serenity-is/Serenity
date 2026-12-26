namespace Serenity.Testing;

/// <summary>A memory database with two connection keys, Default and Second.</summary>
internal sealed class TwoKeysMemoryDb : MemoryDbBase
{
    static TwoKeysMemoryDb()
    {
        System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
    }

    public TwoKeysMemoryDb()
    {
        byKey["Default"] = new MemoryDbInstance("TwoKeys_Default_");
        byKey["Second"] = new MemoryDbInstance("TwoKeys_Second_");
    }

    public MemoryDbInstance Default => byKey["Default"];

    public void Execute(string sql, string connectionKey = "Default")
    {
        using var connection = NewByKey(connectionKey);
        SqlHelper.ExecuteNonQuery(connection, sql);
    }

    public long Scalar(string sql, string connectionKey = "Default")
    {
        using var connection = NewByKey(connectionKey);
        return Convert.ToInt64(SqlHelper.ExecuteScalar(connection, sql));
    }
}
