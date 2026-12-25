namespace Serenity.PropertyGrid;

public partial class BasicPropertyProcessorTests
{
    private class DecimalsRow : Row<DecimalsRow.RowFields>
    {
        [Size(9), Scale(4)]
        public decimal? Rate { get => fields.Rate[this]; set => fields.Rate[this] = value; }

        [Size(9), Scale(0)]
        public decimal? Whole { get => fields.Whole[this]; set => fields.Whole[this] = value; }

        [Size(9)]
        public decimal? NoScale { get => fields.NoScale[this]; set => fields.NoScale[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public DecimalField Rate = null!;
            public DecimalField Whole = null!;
            public DecimalField NoScale = null!;
        }
    }

    private class DecimalsForm
    {
        public decimal? Rate { get; set; }
        public decimal? Whole { get; set; }
    }

    private class DecimalsLimitsForm
    {
        [DecimalEditor(MinValue = 0, MaxValue = 100)]
        public decimal? Rate { get; set; }

        [DecimalEditor(MaxValue = 100)]
        public decimal? Whole { get; set; }
    }

    private class DecimalsOwnForm
    {
        [DecimalEditor(MinValue = 0, MaxValue = 100, Decimals = 1)]
        public decimal? Rate { get; set; }
    }

    private class DecimalsFractionForm
    {
        [DecimalEditor(MinValue = 0, MaxValue = 99.9)]
        public decimal? Rate { get; set; }

        [DecimalEditor(MinValue = 0, MaxValue = 99.99)]
        public decimal? NoScale { get; set; }
    }

    private class DecimalsOptionForm
    {
        [EditorOption("maxValue", "99.95")]
        public decimal? NoScale { get; set; }
    }

    [Theory]
    [InlineData(typeof(DecimalsForm), "Rate", null)]
    [InlineData(typeof(DecimalsForm), "Whole", 0)]
    [InlineData(typeof(DecimalsLimitsForm), "Rate", 4)]
    [InlineData(typeof(DecimalsLimitsForm), "Whole", 0)]
    [InlineData(typeof(DecimalsOwnForm), "Rate", 1)]
    [InlineData(typeof(DecimalsFractionForm), "Rate", null)]
    [InlineData(typeof(DecimalsFractionForm), "NoScale", null)]
    [InlineData(typeof(DecimalsOptionForm), "NoScale", null)]
    public void Decimals_Are_The_Scale_Of_The_Field_If_The_Limits_Do_Not_Tell(Type formType, string name, int? expected)
    {
        var item = new PropertyItem();
        new BasicPropertyProcessor().Process(new PropertyInfoSource(formType.GetProperty(name)!, new DecimalsRow()), item);

        Assert.Equal(expected, item.EditorParams.TryGetValue("decimals", out var decimals) ? decimals : null);
    }
}
