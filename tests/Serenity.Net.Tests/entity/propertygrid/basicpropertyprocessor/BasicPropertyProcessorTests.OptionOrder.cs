namespace Serenity.PropertyGrid;

public partial class BasicPropertyProcessorTests
{
    private class OptionOrderRow : Row<OptionOrderRow.RowFields>
    {
        [EditorOption("rows", 3), EditorOption("cols", 4), FormatterOption("fmt", "row"), FilteringOption("flt", "row"),
            QuickFilterOption("qf", "row")]
        public string? Text { get => fields.Text[this]; set => fields.Text[this] = value; }

        [Size(5), Scale(2)]
        public decimal? Percentage { get => fields.Percentage[this]; set => fields.Percentage[this] = value; }

        public DateOnly? Day { get => fields.Day[this]; set => fields.Day[this] = value; }

        [ModifyPermission("Row:Modify")]
        public string? Protected { get => fields.Protected[this]; set => fields.Protected[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public StringField Text = null!;
            public DecimalField Percentage = null!;
            public DateOnlyField Day = null!;
            public StringField Protected = null!;
        }
    }

    private class OptionOrderForm
    {
        [EditorOption("rows", 10), FormatterOption("fmt", "form"), FilteringOption("flt", "form"),
            QuickFilterOption("Qf", "form")]
        public string? Text { get; set; }

        [DecimalEditor(MinValue = "0.00", MaxValue = "100.00")]
        public decimal? Percentage { get; set; }

        public DateOnly? Day { get; set; }

        [ModifyPermission("Form:Modify")]
        public string? Protected { get; set; }
    }

    private class OptionOrderTextForm
    {
        [StringEditor]
        public decimal? Percentage { get; set; }

        [ModifyPermission("Form:Modify"), InsertPermission("Form:Insert")]
        public string? Protected { get; set; }
    }

    private class OptionLookupItem
    {
        public string? Alpha { get; set; }
        public string? Beta { get; set; }
    }

    private class OptionLookupForm
    {
        [ServiceLookupEditor(typeof(OptionLookupItem), Service = "A/B/List"),
            EditorOption("idField", "Alpha"), EditorOption("textField", "Beta")]
        public string? Item { get; set; }
    }

    private static PropertyItem ProcessOptionOrder(Type formType, string name)
    {
        var item = new PropertyItem();
        new BasicPropertyProcessor().Process(new PropertyInfoSource(formType.GetProperty(name)!,
            new OptionOrderRow()), item);
        return item;
    }

    [Fact]
    public void Options_Of_The_Form_Come_Before_The_Ones_Of_The_Row()
    {
        var item = ProcessOptionOrder(typeof(OptionOrderForm), nameof(OptionOrderForm.Text));

        Assert.Equal(10, item.EditorParams["rows"]);
        Assert.Equal(4, item.EditorParams["cols"]);
        Assert.Equal("form", item.FormatterParams["fmt"]);
        Assert.Equal("form", item.FilteringParams["flt"]);
        Assert.Equal("form", item.QuickFilterParams["qf"]);
    }

    [Fact]
    public void Precision_Of_A_Number_Is_Not_The_Length_Of_Its_Text()
    {
        var item = ProcessOptionOrder(typeof(OptionOrderForm), nameof(OptionOrderForm.Percentage));
        Assert.Null(item.MaxLength);
        Assert.False(item.EditorParams.ContainsKey("maxLength"));
        Assert.Equal("100.00", item.EditorParams["maxValue"]);

        item = ProcessOptionOrder(typeof(OptionOrderTextForm), nameof(OptionOrderTextForm.Percentage));
        Assert.Equal(5, item.MaxLength);
    }

    [Fact]
    public void DateOnly_Has_A_Date_Filter()
    {
        Assert.Equal("Date", ProcessOptionOrder(typeof(OptionOrderForm), nameof(OptionOrderForm.Day)).FilteringType);
    }

    [Fact]
    public void ModifyPermission_Of_The_Form_Is_Used_For_Insert_And_Update()
    {
        var item = ProcessOptionOrder(typeof(OptionOrderForm), nameof(OptionOrderForm.Protected));
        Assert.Equal("Form:Modify", item.InsertPermission);
        Assert.Equal("Form:Modify", item.UpdatePermission);

        item = ProcessOptionOrder(typeof(OptionOrderTextForm), nameof(OptionOrderTextForm.Protected));
        Assert.Equal("Form:Insert", item.InsertPermission);
        Assert.Equal("Form:Modify", item.UpdatePermission);
    }

    [Fact]
    public void Service_Lookup_Can_Have_Its_Fields_In_Editor_Options()
    {
        var item = new PropertyItem();
        new BasicPropertyProcessor().Process(new PropertyInfoSource(
            typeof(OptionLookupForm).GetProperty(nameof(OptionLookupForm.Item))!, null), item);

        Assert.Equal("Alpha", item.EditorParams["idField"]);
        Assert.Equal("Alpha", item.FilteringParams["idField"]);
        Assert.Equal("Beta", item.FilteringParams["textField"]);
    }
}
