namespace Serenity.Services;

public class LocalizationDatabaseTests
{
    [ConnectionKey("Default"), TableName("ProductLang"), ReadPermission(SpecialPermissionKeys.Public)]
    private class ProductLangRow : Row<ProductLangRow.RowFields>, IIdRow, ILocalizationRow
    {
        [Identity, IdProperty]
        public int? LangId { get => fields.LangId[this]; set => fields.LangId[this] = value; }

        public int? ProductId { get => fields.ProductId[this]; set => fields.ProductId[this] = value; }

        [Size(10)]
        public string? LanguageId { get => fields.LanguageId[this]; set => fields.LanguageId[this] = value; }

        [Size(50)]
        public string? Title { get => fields.Title[this]; set => fields.Title[this] = value; }

        [Size(50)]
        public string? Description { get => fields.Description[this]; set => fields.Description[this] = value; }

        [Size(50)]
        public string? Hidden { get => fields.Hidden[this]; set => fields.Hidden[this] = value; }

        [Size(50)]
        public string? Fixed { get => fields.Fixed[this]; set => fields.Fixed[this] = value; }

        StringField ILocalizationRow.CultureIdField => fields.LanguageId;

        public class RowFields : RowFieldsBase
        {
            public Int32Field LangId = null!;
            public Int32Field ProductId = null!;
            public StringField LanguageId = null!;
            public StringField Title = null!;
            public StringField Description = null!;
            public StringField Hidden = null!;
            public StringField Fixed = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Product"), ReadPermission(SpecialPermissionKeys.Public), LocalizationRow(typeof(ProductLangRow))]
    private class ProductRow : Row<ProductRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? ProductId { get => fields.ProductId[this]; set => fields.ProductId[this] = value; }

        [Size(50), NameProperty]
        public string? Title { get => fields.Title[this]; set => fields.Title[this] = value; }

        [Size(50), ReadPermission("Description")]
        public string? Description { get => fields.Description[this]; set => fields.Description[this] = value; }

        [Size(50), MinSelectLevel(SelectLevel.Never), Updatable(false)]
        public string? Hidden { get => fields.Hidden[this]; set => fields.Hidden[this] = value; }

        [Size(50), Updatable(false)]
        public string? Fixed { get => fields.Fixed[this]; set => fields.Fixed[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field ProductId = null!;
            public StringField Title = null!;
            public StringField Description = null!;
            public StringField Hidden = null!;
            public StringField Fixed = null!;
        }
    }

    [ConnectionKey("Default"), TableName("Shared"), ReadPermission(SpecialPermissionKeys.Public), SharedLocalization]
    private class SharedRow : Row<SharedRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [Size(50), NameProperty, Localizable(true)]
        public string? Title { get => fields.Title[this]; set => fields.Title[this] = value; }

        [Size(50), Localizable(true), ReadPermission("Description")]
        public string? Description { get => fields.Description[this]; set => fields.Description[this] = value; }

        [Size(50), Localizable(true), MinSelectLevel(SelectLevel.Never), Updatable(false)]
        public string? Hidden { get => fields.Hidden[this]; set => fields.Hidden[this] = value; }

        [Size(50), Localizable(true), Updatable(false)]
        public string? Fixed { get => fields.Fixed[this]; set => fields.Fixed[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Title = null!;
            public StringField Description = null!;
            public StringField Hidden = null!;
            public StringField Fixed = null!;
        }
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task The_Read_Permission_Of_A_Field_Is_Used_For_Its_Translations(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ProductRow), typeof(ProductLangRow));
        services.Permissions.Add("Description");
        var id = await services.Create(new ProductRow { Title = "t", Description = "d" },
            new() { ["de"] = new() { Title = "t-de", Description = "d-de" } });

        var german = ((ProductRow)(await services.Retrieve<ProductRow>(id, "Localizations")).Localizations!["de"]!);
        Assert.Equal("d-de", german.Description);

        services.Permissions.Clear();
        german = ((ProductRow)(await services.Retrieve<ProductRow>(id, "Localizations")).Localizations!["de"]!);
        Assert.Equal("t-de", german.Title);
        Assert.Null(german.Description);

        foreach (var text in new[] { "d-de", "x" })
            Assert.Equal("ReadOnly", (await Assert.ThrowsAsync<ValidationError>(() =>
                services.Update(id, new ProductRow { Title = "t" }, new() { ["de"] = new() { Description = text } }))).ErrorCode);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task The_Read_Permission_Of_A_Field_Is_Used_For_Its_Shared_Translations(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(SharedRow));
        services.Execute("CREATE TABLE loc_DataTranslations (TranslationId INTEGER PRIMARY KEY AUTOINCREMENT, EntityType TEXT, " +
            "EntityIdInt INTEGER, EntityIdGuid TEXT, EntityIdString TEXT, FieldName TEXT, LanguageId TEXT, Value TEXT, " +
            "UpdateDate DATETIME, UpdateUserId TEXT, UpdateUsername TEXT)");
        services.Permissions.Add("Description");
        var id = await services.Create(new SharedRow { Title = "t", Description = "d" },
            new() { ["de"] = new() { Title = "t-de", Description = "d-de" } });

        var german = ((SharedRow)(await services.Retrieve<SharedRow>(id, "Localizations")).Localizations!["de"]!);
        Assert.Equal("d-de", german.Description);

        services.Permissions.Clear();
        german = ((SharedRow)(await services.Retrieve<SharedRow>(id, "Localizations")).Localizations!["de"]!);
        Assert.Equal("t-de", german.Title);
        Assert.Null(german.Description);

        foreach (var text in new[] { "d-de", "x" })
            Assert.Equal("ReadOnly", (await Assert.ThrowsAsync<ValidationError>(() =>
                services.Update(id, new SharedRow { Title = "t" }, new() { ["de"] = new() { Description = text } }))).ErrorCode);
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Translation_Of_A_Field_That_Is_Never_Selected_Is_Read_Only_For_Every_Value(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ProductRow), typeof(ProductLangRow));
        var id = await services.Create(new ProductRow { Title = "t" }, new() { ["de"] = new() { Hidden = "h", Fixed = "f" } });

        foreach (var text in new[] { "h", "x" })
            Assert.Equal("ReadOnly", (await Assert.ThrowsAsync<ValidationError>(() =>
                services.Update(id, new ProductRow { Title = "t" }, new() { ["de"] = new() { Hidden = text } }))).ErrorCode);

        // one that the user can see may be sent back
        await services.Update(id, new ProductRow { Title = "u" }, new() { ["de"] = new() { Fixed = "f" } });
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task A_Shared_Translation_Of_A_Field_That_Is_Never_Selected_Is_Read_Only_For_Every_Value(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(SharedRow));
        services.Execute("CREATE TABLE loc_DataTranslations (TranslationId INTEGER PRIMARY KEY AUTOINCREMENT, EntityType TEXT, " +
            "EntityIdInt INTEGER, EntityIdGuid TEXT, EntityIdString TEXT, FieldName TEXT, LanguageId TEXT, Value TEXT, " +
            "UpdateDate DATETIME, UpdateUserId TEXT, UpdateUsername TEXT)");
        var id = await services.Create(new SharedRow { Title = "t" }, new() { ["de"] = new() { Hidden = "h", Fixed = "f" } });

        foreach (var text in new[] { "h", "x" })
            Assert.Equal("ReadOnly", (await Assert.ThrowsAsync<ValidationError>(() =>
                services.Update(id, new SharedRow { Title = "t" }, new() { ["de"] = new() { Hidden = text } }))).ErrorCode);

        // one that the user can see may be sent back
        await services.Update(id, new SharedRow { Title = "u" }, new() { ["de"] = new() { Fixed = "f" } });
    }

    [Theory, InlineData(false), InlineData(true)]
    public async Task Clearing_A_Translation_Keeps_The_Ones_That_Are_Not_Sent(bool useAsync)
    {
        using var services = new SqliteServices(useAsync, typeof(ProductRow), typeof(ProductLangRow));
        services.Permissions.Add("Description");
        var id = await services.Create(new ProductRow { Title = "t", Description = "d" },
            new() { ["de"] = new() { Title = "t-de", Description = "d-de" } });

        await services.Update(id, new ProductRow { Title = "t" }, new() { ["de"] = new() { Title = "" } });
        Assert.Equal("null:d-de", services.Query("SELECT NULLIF(Title, ''), Description FROM ProductLang"));

        await services.Update(id, new ProductRow { Title = "t" }, new() { ["de"] = new() { Description = null } });
        Assert.Equal("", services.Query("SELECT Title, Description FROM ProductLang"));
    }
}
