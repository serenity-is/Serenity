namespace Serenity.PropertyGrid;

public partial class BasicPropertyProcessorTests
{
    private class BillingColumnGroupAttribute() : ColumnGroupAttribute("Billing")
    {
    }

    [ColumnsScript("Test.ColumnGroups")]
    private class ColumnGroupColumns
    {
        public string None { get; set; }

        [ColumnGroup("Shipping")]
        public string ShipCity { get; set; }

        [ColumnGroup("Shipping", Title = "Delivery", Hint = "Where it is sent", HeaderCssClass = "ship")]
        public string ShipCountry { get; set; }

        [BillingColumnGroup]
        public string BillCity { get; set; }

        [ColumnGroup(" 2026 / Q1 ", UntilNext = true)]
        public string January { get; set; }

        public string February { get; set; }

        [ColumnGroup("2026/Q2", TextKey = "Site.SecondQuarter")]
        public string April { get; set; }

        public string Total { get; set; }

        [ColumnGroup("Rest", UntilNext = true)]
        public string Rest1 { get; set; }

        [ColumnGroup(null)]
        public string Rest2 { get; set; }

        public string Rest3 { get; set; }

        [ColumnGroup("Literal", Title = "As it is", TextKey = "")]
        public string Literal { get; set; }
    }

    private static Dictionary<string, PropertyItem> ProcessAll(Type type)
    {
        var processor = new BasicPropertyProcessor { Items = [] };
        foreach (var property in type.GetProperties())
        {
            var item = new PropertyItem { Name = property.Name };
            processor.Process(new PropertyInfoSource(property, null), item);
            processor.Items.Add(item);
        }
        return processor.Items.ToDictionary(x => x.Name);
    }

    [Fact]
    public void ColumnGroups_Are_From_The_Outermost_One_With_Implied_Keys()
    {
        var items = ProcessAll(typeof(ColumnGroupColumns));

        Assert.Null(items["None"].ColumnGroups);
        Assert.Equal(["2026", "2026/Q1"], items["January"].ColumnGroups.Select(x => x.Id));
        Assert.Equal(["Columns.Test.ColumnGroups.ColumnGroups.2026", "Columns.Test.ColumnGroups.ColumnGroups.2026/Q1"],
            items["January"].ColumnGroups.Select(x => x.Title));
        Assert.Equal("Billing", Assert.Single(items["BillCity"].ColumnGroups).Id);
    }

    [Fact]
    public void ColumnGroup_Details_Are_Enough_On_One_Of_The_Columns()
    {
        var items = ProcessAll(typeof(ColumnGroupColumns));

        foreach (var name in new[] { "ShipCity", "ShipCountry" })
        {
            var group = Assert.Single(items[name].ColumnGroups);
            Assert.Equal("Shipping", group.Id);
            Assert.Equal("Columns.Test.ColumnGroups.ColumnGroups.Shipping", group.Title);
            Assert.Equal("Columns.Test.ColumnGroups.ColumnGroups.Shipping_Hint", group.Hint);
            Assert.Equal("ship", group.HeaderCssClass);
        }
    }

    [Fact]
    public void ColumnGroup_With_UntilNext_Is_For_The_Columns_After_It_Until_The_Next_One()
    {
        var items = ProcessAll(typeof(ColumnGroupColumns));

        Assert.Equal(["2026", "2026/Q1"], items["February"].ColumnGroups.Select(x => x.Id));
        Assert.Equal(["2026", "2026/Q2"], items["April"].ColumnGroups.Select(x => x.Id));
        Assert.Null(items["Total"].ColumnGroups);
        Assert.NotNull(items["Rest1"].ColumnGroups);
        Assert.Null(items["Rest2"].ColumnGroups);
        Assert.Null(items["Rest3"].ColumnGroups);
    }

    [Fact]
    public void ColumnGroup_TextKey_Replaces_The_Implied_One_And_An_Empty_One_Is_For_A_Literal_Title()
    {
        var items = ProcessAll(typeof(ColumnGroupColumns));

        Assert.Equal("Site.SecondQuarter", items["April"].ColumnGroups[1].Title);
        Assert.Equal("As it is", items["Literal"].ColumnGroups[0].Title);
    }

    private class ColumnGroupWithoutScript
    {
        [ColumnGroup("2026/Q1")]
        public string January { get; set; }
    }

    [Fact]
    public void ColumnGroup_Uses_The_Names_For_A_Type_Without_A_Text_Prefix()
    {
        Assert.Equal(["2026", "Q1"], ProcessAll(typeof(ColumnGroupWithoutScript))["January"].ColumnGroups.Select(x => x.Title));
    }
}
