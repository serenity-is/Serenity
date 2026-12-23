namespace Serenity.Services;

public class LinkingSetRelationDatabaseTests
{
    [ConnectionKey("Default"), TableName("ItemLink"), ReadPermission("Links")]
    private class ItemLinkRow : Row<ItemLinkRow.RowFields>, IIdRow, IIsActiveDeletedRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public int? ItemId { get => fields.ItemId[this]; set => fields.ItemId[this] = value; }

        public int? TagId { get => fields.TagId[this]; set => fields.TagId[this] = value; }

        [Size(5)]
        public string? Kind { get => fields.Kind[this]; set => fields.Kind[this] = value; }

        [NotNull, DefaultValue(1)]
        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

        Int16Field IIsActiveRow.IsActiveField => fields.IsActive;

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public Int32Field ItemId = null!;
            public Int32Field TagId = null!;
            public StringField Kind = null!;
            public Int16Field IsActive = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Item"), ReadPermission(SpecialPermissionKeys.Public)]
    private class ItemRow : Row<ItemRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        [NotMapped, LinkingSetRelation(typeof(ItemLinkRow), "ItemId", "TagId", FilterField = "Kind", FilterValue = "color"), ReadPermission("Colors")]
        public List<int>? Colors { get => fields.Colors[this]; set => fields.Colors[this] = value; }

        [NotMapped, LinkingSetRelation(typeof(ItemLinkRow), "ItemId", "TagId", FilterField = "Kind", FilterValue = "size", PreserveOrder = true), MinSelectLevel(SelectLevel.List)]
        public List<int>? Sizes { get => fields.Sizes[this]; set => fields.Sizes[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public ListField<int> Colors = null!;
            public ListField<int> Sizes = null!;
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task EqualityFilter_Requires_The_Read_Permissions(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ItemRow), typeof(ItemLinkRow));
        var request = new ListRequest { EqualityFilter = new() { ["Colors"] = 7 }, ExcludeColumns = ["Sizes"] };

        await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => services.List<ItemRow>(request));

        services.Permissions.Add("Colors");
        await Assert.ThrowsAsync<ArgumentOutOfRangeException>(() => services.List<ItemRow>(request));

        services.Permissions.Add("Links");
        Assert.Empty((await services.List<ItemRow>(request)).Entities);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task EqualityFilter_Ignores_Other_Sets_And_Deleted_Links(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ItemRow), typeof(ItemLinkRow));
        services.Permissions.UnionWith(["Colors", "Links"]);
        services.Execute("INSERT INTO Item (Name) VALUES ('Color'), ('Size'), ('Deleted')");
        services.Execute("INSERT INTO ItemLink (ItemId, TagId, Kind, IsActive) VALUES (1, 7, 'color', 1), (2, 7, 'size', 1), (3, 7, 'color', -1)");

        var response = await services.List<ItemRow>(new ListRequest { EqualityFilter = new() { ["Colors"] = 7 } });

        Assert.Equal(["Color"], response.Entities.Select(x => x.Name));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Create_Removes_Repeated_Items(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ItemRow), typeof(ItemLinkRow));
        services.Permissions.Add("Links");

        await services.Create(new ItemRow { Name = "A", Sizes = [1, 1, 2] });

        Assert.Equal("1 2", services.Query("SELECT TagId FROM ItemLink"));
    }

    [Theory]
    [InlineData(false, new[] { 3, 1, 2 })]
    [InlineData(true, new[] { 3, 1, 2 })]
    [InlineData(false, new[] { 3, 1 })]
    [InlineData(true, new[] { 3, 1 })]
    [InlineData(false, new[] { 4, 1, 2, 3 })]
    [InlineData(true, new[] { 1, 4, 3 })]
    public async Task PreserveOrder_Saves_The_New_Order(bool useAsync, int[] sizes)
    {
        using var services = new SqliteServices(useAsync, typeof(ItemRow), typeof(ItemLinkRow));
        services.Permissions.Add("Links");
        var id = await services.Create(new ItemRow { Name = "A", Sizes = [1, 2, 3] });

        await services.Update(id, new ItemRow { Sizes = [.. sizes] });

        Assert.Equal(sizes, (await services.Retrieve<ItemRow>(id)).Entity.Sizes);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task PreserveOrder_Keeps_The_Links_If_The_Order_Is_Not_Changed(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ItemRow), typeof(ItemLinkRow));
        services.Permissions.Add("Links");
        var id = await services.Create(new ItemRow { Name = "A", Sizes = [1, 2, 3] });

        await services.Update(id, new ItemRow { Sizes = [1, 3, 4] });

        Assert.Equal("1:1 3:3 4:4", services.Query("SELECT Id, TagId FROM ItemLink WHERE IsActive = 1"));
    }
}
