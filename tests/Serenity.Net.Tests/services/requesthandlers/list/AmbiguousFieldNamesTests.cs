namespace Serenity.Services;

/// <summary>The column name of a property is the name of another property.</summary>
public class AmbiguousFieldNamesTests
{
    [ReadPermission(SpecialPermissionKeys.Public)]
    private class ItemRow : Row<ItemRow.RowFields>, IIdRow
    {
        [Column("item_id"), IdProperty, Identity]
        public int? ItemId { get => fields.ItemId[this]; set => fields.ItemId[this] = value; }

        [Column("Code"), MinSelectLevel(SelectLevel.Explicit)]
        public string? LegacyCode { get => fields.LegacyCode[this]; set => fields.LegacyCode[this] = value; }

        [Column("NewCode")]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        [Column("item_name")]
        public string? ItemName { get => fields.ItemName[this]; set => fields.ItemName[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field ItemId = null!;
            public StringField LegacyCode = null!;
            public StringField Code = null!;
            public StringField ItemName = null!;
        }
    }

    private static string List(ListRequest request)
    {
        string? sql = null;
        using var connection = new MockDbConnection().InterceptExecuteReader(args =>
        {
            sql ??= args.CommandText;
            return new MockDbDataReader();
        });
        new ListRequestHandler<ItemRow>(new NullRequestContext().WithPermissions(x => true)).List(connection, request);
        return sql!;
    }

    [Fact]
    public void Including_And_Excluding_A_Name_Is_Only_For_Its_Property()
    {
        var sql = List(new() { ColumnSelection = ColumnSelection.None, IncludeColumns = ["Code"] });
        Assert.Contains("NewCode", sql);
        Assert.DoesNotContain("T0.[Code]", sql);
        Assert.Contains("T0.[Code]", List(new() { ColumnSelection = ColumnSelection.None, IncludeColumns = ["LegacyCode"] }));

        // the name of a column that is not the one of a property goes on working
        Assert.Contains("item_name", List(new() { ColumnSelection = ColumnSelection.None, IncludeColumns = ["item_name"] }));
        Assert.DoesNotContain("item_name", List(new() { ExcludeColumns = ["item_name"] }));

        sql = List(new() { IncludeColumns = ["LegacyCode"], ExcludeColumns = ["Code"] });
        Assert.Contains("T0.[Code]", sql);
        Assert.DoesNotContain("NewCode", sql);
    }

    [Fact]
    public void Sorts_By_The_Column_Of_The_Property()
    {
        var sql = List(new() { Sort = [new SortBy("LegacyCode")] });
        Assert.Contains("T0.[Code]", sql[sql.IndexOf("ORDER BY", StringComparison.Ordinal)..]);
        sql = List(new() { Sort = [new SortBy("Code")] });
        Assert.Contains("NewCode", sql[sql.IndexOf("ORDER BY", StringComparison.Ordinal)..]);
    }
}
