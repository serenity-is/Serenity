namespace Serenity.Data.Schema;

/// <summary>
/// SQL server metadata provider.
/// </summary>
/// <seealso cref="ISchemaProvider" />
public class SqlServerSchemaProvider : ISchemaProvider
{
    /// <summary>
    /// Gets the default schema.
    /// </summary>
    /// <value>
    /// The default schema.
    /// </value>
    public string DefaultSchema => "dbo";

    /// <inheritdoc/>
    public IEnumerable<FieldInfo> GetFieldInfos(IDbConnection connection, string? schema, string table)
    {
        return connection.Query<FieldInfo>(/*lang=sql*/ """
            SELECT
                COLUMN_NAME [FieldName],
                CASE WHEN DATA_TYPE = 'timestamp' THEN 'rowversion' ELSE DATA_TYPE END [DataType],
                CASE WHEN IS_NULLABLE = 'NO' THEN 0 ELSE 1 END [IsNullable],
                COALESCE(CHARACTER_MAXIMUM_LENGTH, CASE WHEN DATA_TYPE in ('decimal', 'money', 'numeric') THEN NUMERIC_PRECISION ELSE 0 END) [Size],
                COALESCE(NUMERIC_SCALE, 0) [Scale]
            FROM
                INFORMATION_SCHEMA.COLUMNS
            WHERE
                (@sma IS NULL OR TABLE_SCHEMA = @sma)
                AND TABLE_NAME = @tbl
            ORDER BY
                ORDINAL_POSITION
            """, new
        {
            sma = schema,
            tbl = table
        });
    }

    /// <inheritdoc/>
    public IEnumerable<ForeignKeyInfo> GetForeignKeys(IDbConnection connection, string? schema, string table)
    {
        return connection.Query<ForeignKeyInfo>(/*lang=sql*/ """
            SELECT
                fk.name FKName,
                fc.name FKColumn,
                SCHEMA_NAME(pt.schema_id) PKSchema,
                pt.name PKTable,
                pc.name PKColumn
            FROM sys.foreign_keys fk
            INNER JOIN sys.tables ft ON ft.object_id = fk.parent_object_id
            INNER JOIN sys.tables pt ON pt.object_id = fk.referenced_object_id
            INNER JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
            INNER JOIN sys.columns fc ON fc.object_id = fkc.parent_object_id AND fc.column_id = fkc.parent_column_id
            INNER JOIN sys.columns pc ON pc.object_id = fkc.referenced_object_id AND pc.column_id = fkc.referenced_column_id
            WHERE
                (@sma IS NULL OR SCHEMA_NAME(ft.schema_id) = @sma)
                AND ft.name = @tbl
            ORDER BY
                fk.name, fk.object_id, fkc.constraint_column_id
            """, new
        {
            sma = schema,
            tbl = table
        });
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetIdentityFields(IDbConnection connection, string? schema, string table)
    {
        return connection.Query<string>(/*lang=sql*/ """
            SELECT COLUMN_NAME
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE (@schema IS NULL OR TABLE_SCHEMA = @schema) AND TABLE_NAME = @table
            AND COLUMNPROPERTY(object_id(QUOTENAME(TABLE_SCHEMA) + '.' + QUOTENAME(TABLE_NAME)), COLUMN_NAME, 'IsIdentity') = 1
            """,
            new
            {
                schema,
                table
            });
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetPrimaryKeyFields(IDbConnection connection, string? schema, string table)
    {
        return connection.Query<string>(
                "SELECT COLUMN_NAME " +
                "FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS AS tc " +
                "INNER JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS ku " +
                "ON tc.CONSTRAINT_TYPE = 'PRIMARY KEY' " +
                "AND tc.CONSTRAINT_NAME = ku.CONSTRAINT_NAME " +
                "AND tc.TABLE_SCHEMA = ku.TABLE_SCHEMA " +
                "AND tc.TABLE_NAME = ku.TABLE_NAME " +
                "AND (@schema IS NULL OR ku.TABLE_SCHEMA = @schema) " +
                "AND ku.TABLE_NAME = @table " +
                "ORDER BY ku.ORDINAL_POSITION",
            new
            {
                schema,
                table
            });
    }

    private class TableNameSource
    {
        public string? TABLE_SCHEMA { get; set; }
        public required string TABLE_NAME { get; set; }
        public string? TABLE_TYPE { get; set; }
    }

    /// <inheritdoc/>
    public IEnumerable<TableName> GetTableNames(IDbConnection connection)
    {
        return connection.Query<TableNameSource>(
                "SELECT TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE FROM INFORMATION_SCHEMA.TABLES " +
                "ORDER BY TABLE_SCHEMA, TABLE_NAME")
            .Select(x => new TableName
            {
                Schema = x.TABLE_SCHEMA,
                Table = x.TABLE_NAME,
                IsView = x.TABLE_TYPE == "VIEW"
            });
    }
}