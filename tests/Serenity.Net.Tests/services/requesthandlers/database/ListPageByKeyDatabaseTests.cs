namespace Serenity.Services;

public class ListPageByKeyDatabaseTests
{
    [ConnectionKey("Default"), TableName("Writer"), ReadPermission(SpecialPermissionKeys.Public)]
    private class WriterRow : Row<WriterRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? WriterId { get => fields.WriterId[this]; set => fields.WriterId[this] = value; }

        [NameProperty]
        public string? WriterName { get => fields.WriterName[this]; set => fields.WriterName[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field WriterId = null!;
            public StringField WriterName = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Novel"), ReadPermission(SpecialPermissionKeys.Public)]
    private class NovelRow : Row<NovelRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [NameProperty, QuickSearch]
        public string? Title { get => fields.Title[this]; set => fields.Title[this] = value; }

        [ForeignKey("Writer", "WriterId"), LeftJoin("w")]
        public int? WriterId { get => fields.WriterId[this]; set => fields.WriterId[this] = value; }

        [Expression("w.[WriterName]"), MinSelectLevel(SelectLevel.List)]
        public string? WriterName { get => fields.WriterName[this]; set => fields.WriterName[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Title = null!;
            public Int32Field WriterId = null!;
            public StringField WriterName = null!;
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Pages_Are_The_Same_As_The_Ones_Of_The_Whole_List(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(WriterRow), typeof(NovelRow));
        for (var i = 1; i <= 5; i++)
            services.Execute($"INSERT INTO Writer (WriterId, WriterName) VALUES ({i}, 'Writer {i * 3 % 5}')");
        for (var i = 1; i <= 40; i++)
            // some have no writer, and one a writer that doesn't exist
            services.Execute($"INSERT INTO Novel (Id, Title, WriterId) VALUES ({i}, 'Title {i * 7 % 11}', {(i % 8 == 0 ? "NULL" : i % 7)})");

        foreach (var sort in new[] { "Id", "Id DESC", "Title", "WriterName DESC", "WriterId" })
            foreach (var filter in new[] { false, true })
            {
                ListRequest request(int skip, int take) => new()
                {
                    Skip = skip,
                    Take = take,
                    Sort = [new SortBy(sort.Split(' ')[0], sort.EndsWith(" DESC", StringComparison.Ordinal))],
                    ContainsText = filter ? "Title 1" : null
                };

                var all = (await services.List<NovelRow>(request(0, 0))).Entities;
                Assert.Equal(filter ? 7 : 40, all.Count);
                for (var skip = 0; skip < all.Count; skip += 5)
                {
                    services.Commands.Clear();
                    var page = await services.List<NovelRow>(request(skip, 5));
                    Assert.Equal(all.Skip(skip).Take(5).Select(x => (x.Id, x.Title, x.WriterName)), page.Entities.Select(x => (x.Id, x.Title, x.WriterName)));
                    Assert.Equal(all.Count, page.TotalCount);
                    Assert.True((skip > 0 || !sort.StartsWith("Id", StringComparison.Ordinal)) ==
                        services.Commands.Any(x => x.Contains(" IN (")), string.Join("|", services.Commands));
                }
            }
    }
}
