namespace Serenity.Services;

public class ListRequestDatabaseTests
{
    [ConnectionKey("Default"), TableName("Book"), ReadPermission(SpecialPermissionKeys.Public)]
    private class BookRow : Row<BookRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty, QuickSearch]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public int? Pages { get => fields.Pages[this]; set => fields.Pages[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
            public Int32Field Pages = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Article"), ReadPermission(SpecialPermissionKeys.Public)]
    private class ArticleRow : Row<ArticleRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(500), NameProperty, QuickSearch(SearchType.FullTextContains)]
        public string? Body { get => fields.Body[this]; set => fields.Body[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Body = null!;
        }
    }

    private class TranslatedNameBehavior : BaseListBehavior, IImplicitBehavior, IListMapFieldExpressionBehavior
    {
        public bool ActivateFor(IRow row) => row is BookRow;

        public string? MapFieldExpression(IListRequestHandler handler, SqlQuery query, IField field) =>
            field.Name == "Name" ? "(T0.Name || '-de')" : null;
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task An_Equality_Filter_Uses_The_Mapped_Expression(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(BookRow), typeof(TranslatedNameBehavior));
        services.Execute("INSERT INTO Book (Name) VALUES ('a'), ('b')");

        async Task<IEnumerable<int?>> find(object value) =>
            (await services.List<BookRow>(new ListRequest { EqualityFilter = new() { ["Name"] = value } })).Entities.Select(x => x.Id);

        Assert.Equal([1], await find("a-de"));
        Assert.Equal([1, 2], await find(new[] { "a-de", "b-de" }));
        Assert.Empty(await find("a"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task An_Equality_Filter_Works_With_A_Number(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(BookRow));
        services.Execute("INSERT INTO Book (Name, Pages) VALUES ('a', 5), ('b', 6), ('c', 7)");

        async Task<IEnumerable<string?>> find(object value) =>
            (await services.List<BookRow>(new ListRequest { EqualityFilter = new() { ["Pages"] = value } })).Entities.Select(x => x.Name);

        Assert.Equal(["a"], await find("5"));
        Assert.Equal(["a", "c"], await find(new object[] { 5, "7" }));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Spaces_Around_The_Search_Text_Are_Ignored(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(BookRow));
        services.Execute("INSERT INTO Book (Name) VALUES ('first'), ('second')");

        var response = await services.List<BookRow>(new ListRequest { ContainsText = " first " });

        Assert.Equal(["first"], response.Entities.Select(x => x.Name));
    }

    [Theory]
    [InlineData("one", "\"one*\"")]
    [InlineData("one two", "\"one*\" AND \"two*\"")]
    [InlineData("a\"b  (c & d's", "\"a*\" AND \"b*\" AND \"(c*\" AND \"&*\" AND \"d''s*\"")]
    public async Task A_Full_Text_Search_Quotes_Every_Word(string text, string condition)
    {
        using var services = new SqliteServices(false, typeof(ArticleRow));

        // SQLite has no CONTAINS, so only the SQL is checked
        await Assert.ThrowsAsync<Microsoft.Data.Sqlite.SqliteException>(() => services.List<ArticleRow>(new ListRequest { ContainsText = text }));

        Assert.Contains(services.Commands, x => x.Contains("CONTAINS(") && x.Contains(", '" + condition + "')"));
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Full_Text_Search_Without_Words_Finds_Nothing(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ArticleRow));
        services.Execute("INSERT INTO Article (Body) VALUES ('a')");

        Assert.Empty((await services.List<ArticleRow>(new ListRequest { ContainsText = "\"\"" })).Entities);
    }
}
