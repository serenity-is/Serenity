namespace Serenity.Services;

public class LinkingSetRelationPermissionTests
{
    [ConnectionKey("Default"), TableName("PermLink"), ReadPermission(SpecialPermissionKeys.Public)]
    private class PermLinkRow : Row<PermLinkRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public int? ItemId { get => fields.ItemId[this]; set => fields.ItemId[this] = value; }

        [ReadPermission("Tags")]
        public int? TagId { get => fields.TagId[this]; set => fields.TagId[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public Int32Field ItemId = null!;
            public Int32Field TagId = null!;
        }
    }

    [ConnectionKey("Default"), TableName("PermItem"), ReadPermission(SpecialPermissionKeys.Public)]
    private class PermItemRow : Row<PermItemRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotMapped, LinkingSetRelation(typeof(PermLinkRow), "ItemId", "TagId"), MinSelectLevel(SelectLevel.Explicit)]
        public List<int>? Tags { get => fields.Tags[this]; set => fields.Tags[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public ListField<int> Tags = null!;
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task EqualityFilter_Requires_The_Permission_Of_The_Item_Field(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(PermItemRow), typeof(PermLinkRow));
        services.Execute("INSERT INTO PermItem (Name) VALUES ('A'), ('B')");
        services.Execute("INSERT INTO PermLink (ItemId, TagId) VALUES (2, 7)");
        var request = new ListRequest { EqualityFilter = new() { ["Tags"] = 7 } };

        await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => services.List<PermItemRow>(request));

        services.Permissions.Add("Tags");
        Assert.Equal("B", Assert.Single((await services.List<PermItemRow>(request)).Entities).Name);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task EqualityFilter_Ignores_Null_Items(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(PermItemRow), typeof(PermLinkRow));
        services.Permissions.Add("Tags");
        services.Execute("INSERT INTO PermItem (Name) VALUES ('A'), ('B')");
        services.Execute("INSERT INTO PermLink (ItemId, TagId) VALUES (2, 7)");

        var response = await services.List<PermItemRow>(new() { EqualityFilter = new() { ["Tags"] = new object?[] { null, 7 } } });
        Assert.Equal("B", Assert.Single(response.Entities).Name);
    }
}
