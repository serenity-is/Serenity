using System.Globalization;

namespace Serenity.Extensions;

public class SharedLocalizationBehaviorTests
{
    private static NullRequestContext Context(Func<string, bool>? hasPermission = null)
    {
        var behaviors = new MockBehaviorProvider((_, rowType, _) =>
        {
            var behavior = new SharedLocalizationBehavior();
            return behavior.ActivateFor((IRow)Activator.CreateInstance(rowType)!) ? new object[] { behavior } : [];
        });

        return new NullRequestContext(behaviors)
        {
            UserAccessor = new MockUserAccessor(() => "admin", () => "7")
        }.WithPermissions(hasPermission ?? (_ => true));
    }

    private static int CreateRegion(DataTranslationsTestDb db, NullRequestContext context, string name,
        Dictionary<string, DataTranslationsTestRegionRow>? localizations = null)
    {
        using var connection = db.Open();
        var response = new SaveRequestHandler<DataTranslationsTestRegionRow>(context).Create(new MockUnitOfWork(connection), new()
        {
            Entity = new DataTranslationsTestRegionRow { Name = name, Code = "C" },
            Localizations = localizations
        });
        return Convert.ToInt32(response.EntityId, CultureInfo.InvariantCulture);
    }

    private static Dictionary<string, DataTranslationsTestRegionRow>? Retrieve(DataTranslationsTestDb db, int id)
    {
        using var connection = db.Open();
        return new RetrieveRequestHandler<DataTranslationsTestRegionRow>(Context()).Retrieve(connection, new()
        {
            EntityId = id,
            IncludeColumns = ["Localizations"]
        }).Localizations;
    }

    private static List<(string Field, string Language, string? Value, long IntId, string StringId, object? UserId, string? Username)>
        Stored(DataTranslationsTestDb db)
    {
        using var connection = db.Open();
        return [.. connection.Query<(string, string, string?, long, string, object?, string?)>(
            "SELECT FieldName, LanguageId, Value, EntityIdInt, EntityIdString, UpdateUserId, UpdateUsername " +
            "FROM loc_DataTranslations ORDER BY FieldName, LanguageId")];
    }

    [Fact]
    public void Create_Saves_The_Translations_And_Retrieve_Returns_Them()
    {
        using var db = new DataTranslationsTestDb();
        var id = CreateRegion(db, Context(), "North", new()
        {
            ["de"] = new() { Name = "Nord", Notes = "Notizen" },
            ["tr-TR"] = new() { Name = "Kuzey" }
        });

        var stored = Stored(db);
        Assert.Equal(3, stored.Count);
        Assert.All(stored, x =>
        {
            Assert.Equal(id, x.IntId);
            Assert.Equal(DataTranslationTable.NoStringId, x.StringId);
            Assert.Equal("7", Convert.ToString(x.UserId, CultureInfo.InvariantCulture));
            Assert.Equal("admin", x.Username);
        });

        var localizations = Retrieve(db, id);
        Assert.NotNull(localizations);
        Assert.Equal("Nord", localizations["de"].Name);
        Assert.Equal("Notizen", localizations["de"].Notes);
        Assert.Equal("Kuzey", localizations["tr-TR"].Name);
        Assert.False(localizations["tr-TR"].IsAssigned(DataTranslationsTestRegionRow.Fields.Notes));
    }

    [Fact]
    public void Retrieve_Without_The_Localizations_Column_Returns_None()
    {
        using var db = new DataTranslationsTestDb();
        var id = CreateRegion(db, Context(), "North", new() { ["de"] = new() { Name = "Nord" } });

        using var connection = db.Open();
        var response = new RetrieveRequestHandler<DataTranslationsTestRegionRow>(Context()).Retrieve(connection, new() { EntityId = id });
        Assert.Null(response.Localizations);
    }

    [Fact]
    public void Update_Changes_A_Translation_And_Removes_An_Empty_One()
    {
        using var db = new DataTranslationsTestDb();
        var context = Context();
        var id = CreateRegion(db, context, "North", new() { ["de"] = new() { Name = "Nord", Notes = "Notizen" } });

        using (var connection = db.Open())
        {
            new SaveRequestHandler<DataTranslationsTestRegionRow>(context).Update(new MockUnitOfWork(connection), new()
            {
                EntityId = id,
                Entity = new DataTranslationsTestRegionRow { RegionId = id, Name = "North" },
                Localizations = new() { ["de"] = new() { Name = "Norden", Notes = " " } }
            });
        }

        var stored = Assert.Single(Stored(db));
        Assert.Equal(("Name", "de", "Norden"), (stored.Field, stored.Language, stored.Value));
    }

    [Fact]
    public void Delete_Removes_The_Translations_Of_The_Record()
    {
        using var db = new DataTranslationsTestDb();
        var context = Context();
        var id = CreateRegion(db, context, "North", new() { ["de"] = new() { Name = "Nord" } });
        var other = CreateRegion(db, context, "South", new() { ["de"] = new() { Name = "Süd" } });

        using (var connection = db.Open())
            new DeleteRequestHandler<DataTranslationsTestRegionRow>(context).Delete(new MockUnitOfWork(connection), new() { EntityId = id });

        var stored = Assert.Single(Stored(db));
        Assert.Equal(other, stored.IntId);
    }

    [Fact]
    public void A_Field_That_Is_Not_Localizable_Is_Refused()
    {
        using var db = new DataTranslationsTestDb();
        var error = Assert.Throws<ValidationError>(() => CreateRegion(db, Context(), "North",
            new() { ["de"] = new() { Code = "X" } }));
        Assert.Equal("CantLocalize", error.ErrorCode);
    }

    [Fact]
    public void An_Invalid_Language_Is_Refused()
    {
        using var db = new DataTranslationsTestDb();
        var error = Assert.Throws<ValidationError>(() => CreateRegion(db, Context(), "North",
            new() { ["de'; --"] = new() { Name = "X" } }));
        Assert.Equal("InvalidLocalization", error.ErrorCode);
    }

    /// <remarks>
    /// Each text is saved with a query of its own, and the ones of a field that the user can't edit are compared with all
    /// the stored ones.
    /// </remarks>
    [Fact]
    public async Task Too_Many_Languages_Are_Refused()
    {
        static Dictionary<string, T> Languages<T>(int count, Func<T> text) => Enumerable.Range(0, count)
            .ToDictionary(x => "en-" + x.ToString("D3", CultureInfo.InvariantCulture), _ => text());

        using var db = new DataTranslationsTestDb();
        CreateRegion(db, Context(), "North", Languages(500, () => new DataTranslationsTestRegionRow { Name = "Nord" }));
        Assert.Equal(500, Stored(db).Count);
        Assert.Equal("InvalidLocalization", Assert.Throws<ValidationError>(() => CreateRegion(db, Context(), "South",
            Languages(501, () => new DataTranslationsTestRegionRow { Name = "Sud" }))).ErrorCode);

        using var connection = db.Open();
        Assert.Equal("InvalidLocalization", (await Assert.ThrowsAsync<ValidationError>(() =>
            new SaveRequestHandlerAsync<DataTranslationsTestGuidRow>(Context()).CreateAsync(new MockUnitOfWork(connection), new()
            {
                Entity = new DataTranslationsTestGuidRow { Id = Guid.NewGuid(), Name = "South" },
                Localizations = Languages(501, () => new DataTranslationsTestGuidRow { Name = "Sud" })
            }, TestContext.Current.CancellationToken))).ErrorCode);
        Assert.Equal(500, Stored(db).Count);
    }

    [Fact]
    public void A_Field_The_User_Cant_Edit_Is_Refused_Unless_It_Is_Sent_Back_Unchanged()
    {
        using var db = new DataTranslationsTestDb();
        var id = CreateRegion(db, Context(), "North", new() { ["de"] = new() { Notes = "Notizen" } });
        var withoutNotes = Context(permission => permission != "Regions:Notes");

        void Update(string notes)
        {
            using var connection = db.Open();
            new SaveRequestHandler<DataTranslationsTestRegionRow>(withoutNotes).Update(new MockUnitOfWork(connection), new()
            {
                EntityId = id,
                Entity = new DataTranslationsTestRegionRow { RegionId = id, Name = "North" },
                Localizations = new() { ["de"] = new() { Name = "Nord", Notes = notes } }
            });
        }

        Update("Notizen");
        Assert.Contains(Stored(db), x => x.Field == "Name" && x.Value == "Nord");

        Assert.Throws<ValidationError>(() => Update("Changed"));
        Assert.Contains(Stored(db), x => x.Field == "Notes" && x.Value == "Notizen");
    }

    [Fact]
    public async Task Async_Handlers_Save_And_Retrieve_The_Translations_Of_A_Guid_Row()
    {
        using var db = new DataTranslationsTestDb();
        var id = Guid.NewGuid();
        using (var connection = db.Open())
        {
            await new SaveRequestHandlerAsync<DataTranslationsTestGuidRow>(Context()).CreateAsync(new MockUnitOfWork(connection), new()
            {
                Entity = new DataTranslationsTestGuidRow { Id = id, Name = "North" },
                Localizations = new() { ["de"] = new() { Name = "Nord" } }
            }, TestContext.Current.CancellationToken);
        }

        using (var connection = db.Open())
        {
            var response = await new RetrieveRequestHandlerAsync<DataTranslationsTestGuidRow>(Context()).RetrieveAsync(connection, new()
            {
                EntityId = id,
                IncludeColumns = ["Localizations"]
            }, TestContext.Current.CancellationToken);
            Assert.Equal("Nord", response.Localizations?["de"].Name);
        }

        var stored = Assert.Single(Stored(db));
        Assert.Equal(DataTranslationTable.NoIntId, stored.IntId);
    }

    [Fact]
    public void The_Info_Refuses_A_Localizable_Field_That_Is_Not_A_String()
    {
        var error = Assert.Throws<InvalidProgramException>(() => SharedLocalizationInfo.For(typeof(DataTranslationsTestBadRow)));
        Assert.Contains("Quantity", error.Message);
    }
}
