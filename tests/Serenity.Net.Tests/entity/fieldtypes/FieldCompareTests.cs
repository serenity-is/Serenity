namespace Serenity.Data;

public class FieldCompareTests
{
    private sealed record Tag(string Name);

    private sealed class CompareRow : Row<CompareRow.RowFields>
    {
        public class RowFields : RowFieldsBase
        {
            public readonly ListField<object> List;
            public readonly ListField<int?> Numbers;
            public readonly CustomClassField<object> Custom;

            public RowFields()
            {
                List = new(this, "List");
                Numbers = new(this, "Numbers");
                Custom = new(this, "Custom", null, 0, FieldFlags.Default);
            }
        }
    }

    [Fact]
    public void ListField_Compares_Items_Without_An_Order_By_Equality()
    {
        var field = CompareRow.Fields.List;
        var row1 = new CompareRow();
        var row2 = new CompareRow();

        field[row1] = [new Tag("a"), new Tag("b")];
        field[row2] = [new Tag("a"), new Tag("b")];
        Assert.Equal(0, field.IndexCompare(row1, row2));

        field[row2] = [new Tag("a"), new Tag("c")];
        Assert.NotEqual(0, field.IndexCompare(row1, row2));

        field[row2] = [new Tag("a")];
        Assert.True(field.IndexCompare(row1, row2) > 0);

        field[row2] = [new Tag("a"), null];
        Assert.True(field.IndexCompare(row1, row2) > 0);
    }

    [Fact]
    public void ListField_Keeps_The_Order_Of_Items_That_Have_One()
    {
        var field = CompareRow.Fields.Numbers;
        var row1 = new CompareRow();
        var row2 = new CompareRow();

        field[row1] = [1, 2];
        field[row2] = [1, 3];
        Assert.True(field.IndexCompare(row1, row2) < 0);
        Assert.True(field.IndexCompare(row2, row1) > 0);
    }

    [Fact]
    public void CustomClassField_Compares_Values_Without_An_Order_By_Equality()
    {
        var field = CompareRow.Fields.Custom;
        var row1 = new CompareRow();
        var row2 = new CompareRow();

        field[row1] = new Tag("a");
        field[row2] = new Tag("a");
        Assert.Equal(0, field.IndexCompare(row1, row2));

        field[row2] = new Tag("b");
        Assert.NotEqual(0, field.IndexCompare(row1, row2));

        field[row1] = "a";
        field[row2] = "b";
        Assert.True(field.IndexCompare(row1, row2) < 0);
    }
}
