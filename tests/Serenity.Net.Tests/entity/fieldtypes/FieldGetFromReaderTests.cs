using System.Globalization;

namespace Serenity.Data;

public class FieldGetFromReaderTests
{
    private static AllFieldsRow Read(Field field, object value)
    {
        using var reader = new MockDbDataReader([new { Value = value }]);
        reader.Read();
        var row = new AllFieldsRow();
        field.GetFromReader(reader, 0, row);
        return row;
    }

    /// <summary>
    /// A reader like the one of Oracle, that has a number with more digits than a decimal can keep.
    /// </summary>
    private sealed class LongNumberReader() : MockDbDataReader([new { Value = 1.0 / 3 }])
    {
        public override object GetValue(int i) => throw new OverflowException();
        public override bool IsDBNull(int i) => false;
    }

    [Theory]
    [InlineData("en-US")]
    [InlineData("tr-TR")]
    [InlineData("en-GB")]
    public void TimeSpanField_Reads_TimeOnly_With_Seconds(string culture)
    {
        var old = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
        try
        {
            var time = new TimeOnly(15, 6, 7, 8);
            var field = AllFieldsRow.Fields.ATimeSpan;
            Assert.Equal(time.ToTimeSpan(), field[Read(field, time)]);
            Assert.Equal(time.ToTimeSpan(), field.ConvertValue(time, CultureInfo.CurrentCulture));
        }
        finally
        {
            CultureInfo.CurrentCulture = old;
        }
    }

    [Theory]
    [InlineData("en-US")]
    [InlineData("tr-TR")]
    [InlineData("th-TH")]
    [InlineData("fa-IR")]
    [InlineData("ar-SA")]
    public void Date_Fields_Read_Text_Independent_Of_The_Culture(string culture)
    {
        var old = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
        try
        {
            var fld = AllFieldsRow.Fields;
            Assert.Equal(new DateTime(2024, 3, 4, 5, 6, 7), fld.ADateTime[Read(fld.ADateTime, "2024-03-04 05:06:07")]);
            Assert.Equal(new DateOnly(2024, 3, 4), fld.ADateOnly[Read(fld.ADateOnly, "2024-03-04")]);
            Assert.Equal(new DateTimeOffset(2024, 3, 4, 5, 6, 7, TimeSpan.FromHours(3)),
                fld.ADateTimeOffset[Read(fld.ADateTimeOffset, "2024-03-04 05:06:07+03:00")]);
        }
        finally
        {
            CultureInfo.CurrentCulture = old;
        }
    }

    [Fact]
    public void Number_Fields_Read_A_Value_With_Too_Many_Digits()
    {
        using var reader = new LongNumberReader();
        reader.Read();
        var row = new AllFieldsRow();
        var fld = AllFieldsRow.Fields;

        fld.ADecimal.GetFromReader(reader, 0, row);
        fld.ADouble.GetFromReader(reader, 0, row);
        fld.ASingle.GetFromReader(reader, 0, row);
        fld.AVariant.GetFromReader(reader, 0, row);

        Assert.Equal(0.333333333333333m, fld.ADecimal[row]);
        Assert.Equal(1.0 / 3, fld.ADouble[row]);
        Assert.Equal(1f / 3, fld.ASingle[row]);
        Assert.Equal(1.0 / 3, fld.AVariant[row]);
    }

    /// <summary>
    /// A reader like the one of Oracle, whose own type has all of the digits.
    /// </summary>
    private sealed class ManyDigitsReader(string digits) : MockDbDataReader([new { Value = 1 }])
    {
        public override object GetValue(int i) => throw new OverflowException();
        public override double GetDouble(int i) => double.Parse(digits, CultureInfo.InvariantCulture);
        public override object GetProviderSpecificValue(int ordinal) => new System.Text.StringBuilder(digits);
    }

    [Theory]
    [InlineData("12345678901234567.123456789012345678", "12345678901234567.123456789012")]
    [InlineData("0.3333333333333333333333333333333333333333", "0.3333333333333333333333333333")]
    public void DecimalField_Keeps_The_Digits_That_A_Decimal_Can_Have(string digits, string expected)
    {
        using var reader = new ManyDigitsReader(digits);
        reader.Read();
        var row = new AllFieldsRow();

        AllFieldsRow.Fields.ADecimal.GetFromReader(reader, 0, row);
        AllFieldsRow.Fields.AVariant.GetFromReader(reader, 0, row);

        Assert.Equal(decimal.Parse(expected, CultureInfo.InvariantCulture), AllFieldsRow.Fields.ADecimal[row]);
        Assert.Equal(decimal.Parse(expected, CultureInfo.InvariantCulture), AllFieldsRow.Fields.AVariant[row]);
    }

    [Fact]
    public void A_Number_That_Is_Too_Large_For_A_Decimal_Is_A_Double()
    {
        using var reader = new ManyDigitsReader("1e100");
        reader.Read();
        var row = new AllFieldsRow();

        AllFieldsRow.Fields.ADouble.GetFromReader(reader, 0, row);

        Assert.Equal(1e100, AllFieldsRow.Fields.ADouble[row]);
    }

    /// <summary>
    /// A reader like the ones of Oracle and Firebird, that can't convert a text to a Guid.
    /// </summary>
    private sealed class TextGuidReader(string value) : MockDbDataReader([new { Value = value }])
    {
        public override Guid GetGuid(int i) => throw new InvalidCastException();
    }

    [Fact]
    public void GuidField_Reads_Text_When_The_Driver_Can_Not()
    {
        var guid = Guid.NewGuid();
        using var reader = new TextGuidReader(guid.ToString());
        reader.Read();
        var row = new AllFieldsRow();

        AllFieldsRow.Fields.AGuid.GetFromReader(reader, 0, row);

        Assert.Equal(guid, AllFieldsRow.Fields.AGuid[row]);
        Assert.Equal(guid, AllFieldsRow.Fields.AGuid[Read(AllFieldsRow.Fields.AGuid, guid)]);
    }
}
