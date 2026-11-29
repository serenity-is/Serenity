namespace Serenity.Testing;

public static class MemoryDbExtensions
{
    public static void CreateTable<TFields>(this MemoryDbBase db)
        where TFields : RowFieldsBase
    {
        CreateTable(db, RowFieldsProvider.Resolve<TFields>());
    }

    public static void CreateTable(this MemoryDbBase db, RowFieldsBase fields)
    {
        var schema = fields.Schema;
        if (!string.IsNullOrEmpty(schema))
        {
            schema = SqlSyntax.Unquote(schema);
            var instance = db.GetDbInstanceByKey(fields.ConnectionKey);
            instance.EnsureSchema(schema);
        }

        var sb = new StringBuilder();
        sb.Append("CREATE TABLE ");
        sb.Append(fields.TableName);
        sb.Append('(');
        int fieldCount = 0;
        string hasAutoIncrement = null;
        foreach (var field in fields)
        {
            if (field.IsTableField())
            {
                if (fieldCount++ > 0)
                    sb.Append(',');

                sb.Append(field.Name);
                sb.Append(' ');
                sb.Append(ToFieldType(field));

                if ((field.Flags & FieldFlags.AutoIncrement) == FieldFlags.AutoIncrement &&
                    (field.Type == FieldType.Int32 ||
                     field.Type == FieldType.Int64) &&
                     hasAutoIncrement == null)
                {
                    sb.Append(" PRIMARY KEY AUTOINCREMENT");
                    hasAutoIncrement ??= field.Name;
                }
            }
        }
        sb.Append(')');

        using var connection = db.NewByKey(fields.ConnectionKey);
        SqlHelper.ExecuteNonQuery(connection, sb.ToString());
    }

    /// <summary>
    /// Creates the shared table of the translations of the rows with a <see cref="SharedLocalizationAttribute"/>,
    /// <see cref="DataTranslationTable.TableName"/>, in a database, in the shape its migration creates it.
    /// </summary>
    /// <param name="db">The memory database.</param>
    /// <param name="connectionKey">The connection key of the database, e.g. the one of the localized rows.</param>
    public static void CreateDataTranslationsTable(this MemoryDbBase db, string connectionKey)
    {
        using var connection = db.NewByKey(connectionKey);
        SqlHelper.ExecuteNonQuery(connection, "CREATE TABLE " + DataTranslationTable.TableName + " (" +
            DataTranslationTable.TranslationId + " INTEGER PRIMARY KEY AUTOINCREMENT, " +
            DataTranslationTable.EntityType + " TEXT COLLATE NOCASE NOT NULL, " +
            DataTranslationTable.EntityIdInt + " INTEGER NOT NULL, " +
            DataTranslationTable.EntityIdGuid + " UNIQUEIDENTIFIER NOT NULL, " +
            DataTranslationTable.EntityIdString + " TEXT COLLATE NOCASE NOT NULL, " +
            DataTranslationTable.FieldName + " TEXT COLLATE NOCASE NOT NULL, " +
            DataTranslationTable.LanguageId + " TEXT COLLATE NOCASE NOT NULL, " +
            DataTranslationTable.Value + " TEXT, " +
            DataTranslationTable.UpdateDate + " DATETIME, " +
            DataTranslationTable.UpdateUserId + " TEXT, " +
            DataTranslationTable.UpdateUsername + " TEXT)");
        SqlHelper.ExecuteNonQuery(connection, "CREATE UNIQUE INDEX UQ_loc_DataTranslations_Key ON " +
            DataTranslationTable.TableName + " (" + DataTranslationTable.EntityType + ", " + DataTranslationTable.EntityIdInt + ", " +
            DataTranslationTable.EntityIdGuid + ", " + DataTranslationTable.EntityIdString + ", " +
            DataTranslationTable.FieldName + ", " + DataTranslationTable.LanguageId + ")");
    }

    private static string ToFieldType(Field field)
    {
        if (field is StringField)
            return "TEXT COLLATE NOCASE";

        if (field is BooleanField)
            return "INTEGER";

        if (field is DateTimeField ||
            field is DateTimeOffsetField ||
            field is DateOnlyField)
            return "DATETIME";

        if (field is Int16Field ||
            field is Int32Field ||
            field is Int64Field)
            return "INTEGER";

        if (field is SingleField ||
            field is DoubleField)
            return "DOUBLE";

        if (field is DecimalField)
            return "NUMERIC";

        return "TEXT COLLATE NOCASE";
    }
}