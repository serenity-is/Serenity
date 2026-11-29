using FluentMigrator.Runner;
using FluentMigrator.Runner.Initialization;

namespace Serenity.Extensions;

/// <summary>
/// An in-memory database with the test rows, and the table of the translations created by the migration.
/// </summary>
internal sealed class DataTranslationsTestDb : MemoryDbBase
{
    public DataTranslationsTestDb(bool migrate = true)
    {
        System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
        byKey["Default"] = new MemoryDbInstance("DataTranslationsTests_");
        this.CreateTable<DataTranslationsTestRegionRow.RowFields>();
        this.CreateTable<DataTranslationsTestGuidRow.RowFields>();
        if (migrate)
            Migrate("Default");
    }

    /// <summary>
    /// Runs the migrations of Serenity.Extensions in a database like a runner does, requesting the tag of the table of the
    /// translations only when <paramref name="requestTranslations"/> is true.
    /// </summary>
    public void Migrate(string databaseKey, bool requestTranslations = true)
    {
        var connectionString = TryGetConnectionString(databaseKey).ConnectionString;
        using var services = new ServiceCollection()
            .AddFluentMigratorCore()
            .Configure<RunnerOptions>(options =>
            {
                options.Tags = requestTranslations ?
                    [TargetDBAttribute.GetTag(databaseKey), DataTranslationsMigration.Tag] :
                    [TargetDBAttribute.GetTag(databaseKey)];
                options.IncludeUntaggedMigrations = false;
            })
            .ConfigureRunner(builder =>
            {
                builder.AddSQLite()
                    .WithGlobalConnectionString(connectionString)
                    .ScanIn(typeof(DataTranslationsMigration).Assembly).For.Migrations();
                builder.WithRunnerConventions(new MigrationRunnerConventions
                {
                    TypeHasMatchingTags = MigrationTagUtils.CreateMatcher()
                });
            })
            .BuildServiceProvider();
        using var scope = services.CreateScope();
        try
        {
            scope.ServiceProvider.GetRequiredService<IMigrationRunner>().MigrateUp();
        }
        catch (FluentMigrator.Runner.Exceptions.MissingMigrationsException)
        {
            // like the DataMigrations of the templates, as no migration matches when the tag is not requested
        }
    }

    public System.Data.IDbConnection Open() => NewByKey("Default");

    public bool TableExists()
    {
        using var connection = Open();
        return connection.Query<string>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'loc_DataTranslations'")
            .Any();
    }
}
