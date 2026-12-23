namespace Serenity.Data.Schema;

/// <summary>
/// PostgreSQL metadata provider.
/// </summary>
/// <seealso cref="ISchemaProvider" />
public class PostgresSchemaProvider : ISchemaProvider
{
    /// <summary>
    /// Gets the default schema.
    /// </summary>
    /// <value>
    /// The default schema.
    /// </value>
    public string DefaultSchema => "public";

    /// <inheritdoc/>
    public IEnumerable<FieldInfo> GetFieldInfos(IDbConnection connection, string? schema, string table)
    {
        const string query = /*lang=sql*/ """
            SELECT  
             column_name "FieldName",
                data_type "DataType",
                CASE WHEN is_nullable = 'NO' THEN 0 ELSE 1 END "IsNullable",
                CASE WHEN is_identity = 'YES' OR column_default LIKE 'nextval(%' THEN 1 ELSE 0 END "IsIdentity",
                COALESCE(character_maximum_length, CASE WHEN data_type = 'numeric' OR
                    data_type = 'decimal' THEN numeric_precision ELSE 0 END, 0) "Size",
                COALESCE(numeric_scale, 0) "Scale"
            FROM information_schema.COLUMNS
            WHERE (@sma IS NULL OR table_schema = @sma) and table_name = @tbl
            ORDER BY ordinal_position
            """;
        var parameters = new
        {
            sma = schema,
            tbl = table
        };

        try
        {
            return connection.Query<FieldInfo>(query, parameters).ToList();
        }
        catch (Exception ex) when (IsUndefinedColumn(ex))
        {
            // information_schema.columns.is_identity was added in PostgreSQL 10.
            // Retry without it so PostgreSQL 9.x can still report serial columns.
            return connection.Query<FieldInfo>(/*lang=sql*/ """
                SELECT
                    column_name "FieldName",
                    data_type "DataType",
                    CASE WHEN is_nullable = 'NO' THEN 0 ELSE 1 END "IsNullable",
                    CASE WHEN column_default LIKE 'nextval(%' THEN 1 ELSE 0 END "IsIdentity",
                    COALESCE(character_maximum_length, CASE WHEN data_type = 'numeric' OR
                        data_type = 'decimal' THEN numeric_precision ELSE 0 END, 0) "Size",
                    COALESCE(numeric_scale, 0) "Scale"
                FROM information_schema.COLUMNS
                WHERE (@sma IS NULL OR table_schema = @sma) and table_name = @tbl
                ORDER BY ordinal_position
                """, parameters).ToList();
        }
    }

    /// <inheritdoc/>
    public IEnumerable<ForeignKeyInfo> GetForeignKeys(IDbConnection connection, string? schema, string table)
    {
        return connection.Query<ForeignKeyInfo>(/*lang=sql*/ """
            SELECT
                o.conname AS FKName,
                fa.attname AS FKColumn,
                (SELECT nspname FROM pg_namespace WHERE oid = f.relnamespace) AS PKSchema,
                f.relname AS PKTable,
                pa.attname AS PKColumn
            FROM
                pg_constraint o
                JOIN pg_class m ON m.oid = o.conrelid
                JOIN pg_class f ON f.oid = o.confrelid
                JOIN LATERAL unnest(o.conkey) WITH ORDINALITY AS fk_col(attnum, ord) ON true
                JOIN pg_attribute fa ON fa.attrelid = m.oid AND fa.attnum = fk_col.attnum AND fa.attisdropped = false
                JOIN LATERAL unnest(o.confkey) WITH ORDINALITY AS pk_col(attnum, ord) ON pk_col.ord = fk_col.ord
                JOIN pg_attribute pa ON pa.attrelid = f.oid AND pa.attnum = pk_col.attnum AND pa.attisdropped = false
            WHERE
                o.contype = 'f' AND m.relkind IN ('r', 'p')
                AND (@sma IS NULL OR (SELECT nspname FROM pg_namespace WHERE oid = m.relnamespace) = @sma)
                AND m.relname = @tbl
                -- a key to a partitioned table also has one for each of its partitions
                AND NOT EXISTS (
                    SELECT 1 FROM pg_constraint p
                    JOIN pg_inherits i ON i.inhparent = p.confrelid AND i.inhrelid = o.confrelid
                    WHERE p.contype = 'f' AND p.conrelid = o.conrelid AND p.conkey = o.conkey)
            ORDER BY o.conname, fk_col.ord
            """, new
        {
            sma = schema,
            tbl = table
        });
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetIdentityFields(IDbConnection connection, string? schema, string table)
    {
        var parameters = new
        {
            sma = schema,
            tbl = table
        };

        try
        {
            // is_identity is available starting with PostgreSQL 10. Keep the
            // nextval check as well for legacy serial columns.
            return connection.Query<string>(/*lang=sql*/ """
                SELECT column_name
                FROM information_schema.COLUMNS
                WHERE (@sma IS NULL OR TABLE_SCHEMA = @sma) AND TABLE_NAME = @tbl
                AND (is_identity = 'YES' OR column_default LIKE 'nextval(%')
                """, parameters).ToList();
        }
        catch (Exception ex) when (IsUndefinedColumn(ex))
        {
            // PostgreSQL 9.x has no is_identity column; it predates identity columns,
            // but serial columns are still detectable through column_default.
            return connection.Query<string>(/*lang=sql*/ """
                SELECT column_name
                FROM information_schema.COLUMNS
                WHERE (@sma IS NULL OR TABLE_SCHEMA = @sma) AND TABLE_NAME = @tbl
                AND column_default LIKE 'nextval(%'
                """, parameters).ToList();
        }
    }

    // PostgreSQL SQLSTATE 42703 identifies an undefined column, which is the expected
    // error when an older server encounters information_schema.columns.is_identity.
    private static bool IsUndefinedColumn(Exception exception) =>
        string.Equals(exception.GetType().GetProperty("SqlState")?.GetValue(exception) as string,
            "42703", StringComparison.Ordinal);

    /// <inheritdoc/>
    public IEnumerable<string> GetPrimaryKeyFields(IDbConnection connection, string? schema, string table)
    {
        // Direct catalog comparison (no string interpolation, no to_regclass):
        // to_regclass(quote_ident(NULL) || ...) returns NULL, so a null schema
        // would match nothing. The null guard means "any schema", consistent
        // with the other methods. Key order is the indkey array order, not the
        // physical column order.
        return connection.Query<string>(
            /*lang=sql*/ """
            SELECT pg_attribute.attname
                FROM pg_index, pg_class, pg_attribute, pg_namespace
                WHERE pg_class.relname = @tbl
                AND indrelid = pg_class.oid
                AND (@sma IS NULL OR nspname = @sma)
                AND pg_class.relnamespace = pg_namespace.oid
                AND pg_attribute.attrelid = pg_class.oid
                AND pg_attribute.attnum = any(pg_index.indkey)
                AND indisprimary
                ORDER BY array_position(pg_index.indkey, pg_attribute.attnum)
            """, new
            {
                sma = schema,
                tbl = table
            });
    }

    private class TableNameSource
    {
#pragma warning disable IDE1006 // Naming Styles
        public string? table_schema { get; set; }
        public string? table_name { get; set; }
        public string? table_type { get; set; }
#pragma warning restore IDE1006 // Naming Styles
    }

    /// <inheritdoc/>
    public IEnumerable<TableName> GetTableNames(IDbConnection connection)
    {
        return connection.Query<TableNameSource>(
                "SELECT table_schema, table_name, table_type " +
                "FROM information_schema.tables " +
                "WHERE table_schema NOT IN ('pg_catalog', 'information_schema') " +
                "ORDER BY table_schema, table_name")
            .Select(x => new TableName
            {
                Schema = x.table_schema,
                Table = x.table_name!,
                IsView = x.table_type == "VIEW"
            });
    }
}
