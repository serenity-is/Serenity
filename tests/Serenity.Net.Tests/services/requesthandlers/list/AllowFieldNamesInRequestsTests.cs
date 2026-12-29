using System.Text.Json;

namespace Serenity.Services;

public class AllowFieldNamesInRequestsTests
{
    [ReadPermission(SpecialPermissionKeys.Public)]
    private class CustomerRow : Row<CustomerRow.RowFields>, IIdRow
    {
        [Column("customer_id"), IdProperty, Identity]
        public int? CustomerId { get => fields.CustomerId[this]; set => fields.CustomerId[this] = value; }

        [Column("customer_name"), QuickSearch]
        public string? CustomerName { get => fields.CustomerName[this]; set => fields.CustomerName[this] = value; }

        [Column("secret_code"), ReadPermission("Secret")]
        public string? SecretCode { get => fields.SecretCode[this]; set => fields.SecretCode[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field CustomerId = null!;
            public StringField CustomerName = null!;
            public StringField SecretCode = null!;
        }
    }

    private static void WithSetting(bool? value, Action action)
    {
        var old = EntitySettings.SetLocalAllowFieldNamesInRequests(value);
        try
        {
            action();
        }
        finally
        {
            EntitySettings.SetLocalAllowFieldNamesInRequests(old);
        }
    }

    private static string List(ListRequest request)
    {
        string? sql = null;
        using var connection = new MockDbConnection()
            .InterceptExecuteReader(args =>
            {
                sql ??= args.CommandText;
                return new MockDbDataReader();
            });
        new ListRequestHandler<CustomerRow>(new NullRequestContext().WithPermissions(x => x != "Secret"))
            .List(connection, request);
        return sql!;
    }

    [Fact]
    public void Default_Refuses_The_Column_Name_Of_A_Property()
    {
        Assert.False(EntitySettings.AllowFieldNamesInRequests);

        Assert.Throws<ValidationError>(() => List(new() { Criteria = new Criteria("customer_name") == "x" }));
        Assert.Throws<ArgumentOutOfRangeException>(() => List(new() { EqualityFilter = new() { ["customer_name"] = "x" } }));
        Assert.Throws<ArgumentOutOfRangeException>(() => List(new() { ContainsText = "x", ContainsField = "customer_name" }));
        Assert.Throws<JsonException>(() =>
            JsonSerializer.Deserialize<CustomerRow>("""{"customer_name":"x"}""", JSON.Defaults.Strict));
    }

    [Fact]
    public void Setting_Allows_Column_Names_With_The_Same_Result_As_Property_Names()
    {
        WithSetting(true, () =>
        {
            Assert.Equal(List(new() { Criteria = new Criteria("CustomerName") == "x" }),
                List(new() { Criteria = new Criteria("customer_name") == "x" }));

            Assert.Equal(List(new() { EqualityFilter = new() { ["CustomerName"] = "x" } }),
                List(new() { EqualityFilter = new() { ["customer_name"] = "x" } }));

            Assert.Equal(List(new() { ContainsText = "x", ContainsField = "CustomerName" }),
                List(new() { ContainsText = "x", ContainsField = "customer_name" }));

            Assert.Equal(List(new() { Sort = [new SortBy("CustomerName", true)] }),
                List(new() { Sort = [new SortBy("customer_name", true)] }));

            Assert.Equal(List(new() { DistinctFields = [new SortBy("CustomerName")] }),
                List(new() { DistinctFields = [new SortBy("customer_name")] }));

            Assert.Equal("x", JsonSerializer.Deserialize<CustomerRow>("""{"customer_name":"x"}""", JSON.Defaults.Strict)!.CustomerName);
        });
    }

    [Fact]
    public void Setting_Still_Checks_The_Permission_Of_The_Field()
    {
        WithSetting(true, () =>
            Assert.Equal("CantFilterField", Assert.Throws<ValidationError>(() =>
                List(new() { Criteria = new Criteria("secret_code") == "x" })).ErrorCode));
    }

    [Fact]
    public void Setting_Refuses_Unknown_Names()
    {
        WithSetting(true, () =>
            Assert.Throws<ValidationError>(() => List(new() { Criteria = new Criteria("unknown_name") == "x" })));
    }

    [Fact]
    public void Local_Setting_Overrides_The_Global_One_And_Is_Restored()
    {
        WithSetting(true, () => Assert.True(EntitySettings.AllowFieldNamesInRequests));
        Assert.False(EntitySettings.AllowFieldNamesInRequests);
    }
}
