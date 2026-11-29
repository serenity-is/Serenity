namespace Serenity.Extensions;

public class DataTranslationsMigrationTests
{
    private sealed class Connections : MemoryDbBase
    {
        public Connections()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            var instance = new MemoryDbInstance("DataTranslationsMigrationTests_");
            instance.FallbackFor.Add("Fallback");
            byKey["Default"] = instance;
            byKey["Other"] = new MemoryDbInstance("DataTranslationsMigrationTests_Other_");
        }
    }

    [Fact]
    public void The_Table_Is_Only_Created_Where_The_Tag_Is_Requested()
    {
        using (var db = new DataTranslationsTestDb(migrate: false))
        {
            db.Migrate("Default", requestTranslations: false);
            Assert.False(db.TableExists());
        }

        using (var db = new DataTranslationsTestDb(migrate: false))
        {
            db.Migrate("Default");
            Assert.True(db.TableExists());
            // a second run doesn't fail, as the migration is recorded in the database
            db.Migrate("Default");
            Assert.True(db.TableExists());
        }
    }

    [Fact]
    public void IsNeededIn_Tells_The_Databases_Of_The_Rows_With_SharedLocalization()
    {
        using var connections = new Connections();
        var typeSource = new MockTypeSource(typeof(DataTranslationsTestRegionRow), typeof(DataTranslationsTestCodeRow));

        Assert.True(DataTranslationsMigration.IsNeededIn("Default", typeSource, connections));
        Assert.True(DataTranslationsMigration.IsNeededIn("Other", typeSource, connections));
        Assert.True(DataTranslationsMigration.IsNeededIn("Fallback", typeSource, connections));

        var onlyOther = new MockTypeSource(typeof(DataTranslationsTestCodeRow));
        Assert.False(DataTranslationsMigration.IsNeededIn("Default", onlyOther, connections));
        Assert.False(DataTranslationsMigration.IsNeededIn("Default", new MockTypeSource(), connections));
    }
}
