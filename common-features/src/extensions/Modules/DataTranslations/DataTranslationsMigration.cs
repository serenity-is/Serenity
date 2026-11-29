using FluentMigrator;

namespace Serenity.Extensions;

/// <summary>
/// Creates the shared table of the translations of the rows with a <see cref="SharedLocalizationAttribute"/>,
/// <see cref="DataTranslationTable.TableName"/>. It has to be in the database of those rows, so that a list query can take
/// the translations from it, so it targets no real database, <see cref="DatabaseKey"/>: a migration runner requests its
/// <see cref="Tag"/> for each database that needs it, see <see cref="IsNeededIn"/>, and it runs once in each of them.
/// </summary>
/// <param name="userEntityOptions">The options of the user row, for the type of <c>UpdateUserId</c>.</param>
[TargetDB(DatabaseKey), MigrationKey(20261130_0018)]
public class DataTranslationsMigration(IOptions<UserEntityOptions>? userEntityOptions = null) : Migration
{
    /// <summary>
    /// The placeholder database key the migration targets. No connection has it.
    /// </summary>
    public const string DatabaseKey = "DataTranslations";

    /// <summary>
    /// The tag that a migration runner requests in a database to create the table there, e.g. <c>db:DataTranslations</c>.
    /// </summary>
    public static readonly string Tag = TargetDBAttribute.GetTag(DatabaseKey);

    /// <inheritdoc />
    public override void Up()
    {
        if (Schema.Table(DataTranslationTable.TableName).Exists())
            return;

        Create.Table(DataTranslationTable.TableName)
            .WithColumn(DataTranslationTable.TranslationId).AsInt64().IdentityKey(this)
            .WithColumn(DataTranslationTable.EntityType).AsString(DataTranslationTable.EntityTypeSize).NotNullable()
            .WithColumn(DataTranslationTable.EntityIdInt).AsInt64().NotNullable()
            .WithColumn(DataTranslationTable.EntityIdGuid).AsGuid().NotNullable()
            .WithColumn(DataTranslationTable.EntityIdString).AsString(DataTranslationTable.EntityIdStringSize).NotNullable()
            .WithColumn(DataTranslationTable.FieldName).AsString(DataTranslationTable.FieldNameSize).NotNullable()
            .WithColumn(DataTranslationTable.LanguageId).AsString(DataTranslationTable.LanguageIdSize).NotNullable()
            .WithColumn(DataTranslationTable.Value).AsString(int.MaxValue).Nullable()
            .WithColumn(DataTranslationTable.UpdateDate).AsDateTime().Nullable()
            .WithColumn(DataTranslationTable.UpdateUserId).AsUserIdType(userEntityOptions).Nullable()
            .WithColumn(DataTranslationTable.UpdateUsername).AsString(DataTranslationTable.UpdateUsernameSize).Nullable();

        // the record comes first, so loading the translations of a record and the subquery of a list both seek it
        Create.Index("UQ_loc_DataTranslations_Key")
            .OnTable(DataTranslationTable.TableName)
            .OnColumn(DataTranslationTable.EntityType).Ascending()
            .OnColumn(DataTranslationTable.EntityIdInt).Ascending()
            .OnColumn(DataTranslationTable.EntityIdGuid).Ascending()
            .OnColumn(DataTranslationTable.EntityIdString).Ascending()
            .OnColumn(DataTranslationTable.FieldName).Ascending()
            .OnColumn(DataTranslationTable.LanguageId).Ascending()
            .WithOptions().Unique();
    }

    /// <inheritdoc />
    public override void Down()
    {
        Delete.Table(DataTranslationTable.TableName);
    }

    /// <summary>
    /// Tells whether the table is needed in a database: whether a row type with a <see cref="SharedLocalizationAttribute"/>
    /// has a connection key that resolves to it, through the connection key fallbacks.
    /// </summary>
    /// <param name="databaseKey">The connection key of the database a migration runner migrates.</param>
    /// <param name="typeSource">The type source to look for the row types in.</param>
    /// <param name="sqlConnections">The connections, for the connection key fallbacks.</param>
    public static bool IsNeededIn(string databaseKey, ITypeSource typeSource, ISqlConnections sqlConnections)
    {
        ArgumentException.ThrowIfNullOrEmpty(databaseKey);
        ArgumentNullException.ThrowIfNull(typeSource);
        ArgumentNullException.ThrowIfNull(sqlConnections);

        var fallbacks = sqlConnections as IConnectionKeyFallbacks;
        string Resolve(string key) => fallbacks?.ResolveConnectionKey(key) ?? key;

        var target = Resolve(databaseKey);
        foreach (var type in typeSource.GetTypesWithAttribute(typeof(SharedLocalizationAttribute)))
        {
            if (type.IsAbstract || !typeof(IRow).IsAssignableFrom(type) || Activator.CreateInstance(type) is not IRow row)
                continue;

            if (row.Fields.ConnectionKey is { Length: > 0 } key &&
                string.Equals(Resolve(key), target, StringComparison.OrdinalIgnoreCase))
                return true;
        }

        return false;
    }
}
