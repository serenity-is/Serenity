namespace Serenity.Localization;

public partial class PropertyItemsLocalTextRegistrationTests
{
    [ColumnsScript("Test.Groups")]
    private class ColumnGroupTexts
    {
        [ColumnGroup("Shipping")]
        public string ShipCity { get; set; }

        [ColumnGroup("Shipping", Title = "Delivery", Hint = "Where it is sent")]
        public string ShipCountry { get; set; }

        [ColumnGroup("Shipping")]
        public string ShipName { get; set; }

        [ColumnGroup("2026/Q1")]
        public string January { get; set; }

        [ColumnGroup("2026/Q2", TextKey = "Site.SecondQuarter")]
        public string April { get; set; }

        [ColumnGroup("Literal", TextKey = "")]
        public string Literal { get; set; }

        [ColumnGroup(null)]
        public string None { get; set; }
    }

    [Fact]
    public void ColumnGroup_Texts_Are_Registered_With_The_Title_Or_Else_The_Name()
    {
        var registry = new LocalTextRegistry();
        PropertyItemsLocalTextRegistration.AddPropertyItemsTexts(registry, new MockTypeSource(typeof(ColumnGroupTexts)));

        Assert.Equal([
            "Columns.Test.Groups.ColumnGroups.2026/Q1=Q1",
            "Columns.Test.Groups.ColumnGroups.2026=2026",
            "Columns.Test.Groups.ColumnGroups.Shipping=Delivery",
            "Columns.Test.Groups.ColumnGroups.Shipping_Hint=Where it is sent",
            "Site.SecondQuarter=Q2"
        ], registry.GetAllTexts(false).Select(x => x.Key.Key + "=" + x.Value).Order(StringComparer.Ordinal));
    }
}
