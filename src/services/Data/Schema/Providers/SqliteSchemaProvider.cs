namespace Serenity.Data.Schema;

/// <summary>
/// SQLite metadata provider.
/// </summary>
/// <seealso cref="ISchemaProvider" />
public class SqliteSchemaProvider : ISchemaProvider
{
    /// <summary>
    /// Gets the default schema.
    /// </summary>
    /// <value>
    /// The default schema.
    /// </value>
    public string? DefaultSchema => null;

    /// <summary>
    /// Builds a PRAGMA statement with an escaped table reference.
    /// PRAGMAs take no bound parameters, so the name is interpolated
    /// double-quoted with <c>"</c> escaped as <c>""</c> (verified against
    /// SQLite: brackets don't support a <c>]]</c> escape, and single
    /// quotes are parsed as string literals). A non-empty schema qualifies
    /// the PRAGMA for attached databases (<c>PRAGMA "schema".name(...)</c>).
    /// </summary>
    private static string PragmaTableRef(string pragma, string? schema, string table)
    {
        ArgumentException.ThrowIfNullOrEmpty(table);

        var tableRef = "\"" + table.Replace("\"", "\"\"") + "\"";
        if (string.IsNullOrEmpty(schema))
            return "PRAGMA " + pragma + "(" + tableRef + ")";

        return "PRAGMA \"" + schema.Replace("\"", "\"\"") + "\"." + pragma + "(" + tableRef + ")";
    }

    private class FieldInfoSource
    {
#pragma warning disable IDE1006 // Naming Styles
        public required string name { get; set; }
        public string? type { get; set; }
        public int notnull { get; set; }
        public int pk { get; set; }
        public int hidden { get; set; }
#pragma warning restore IDE1006 // Naming Styles
    }

    /// <inheritdoc/>
    public IEnumerable<FieldInfo> GetFieldInfos(IDbConnection connection, string? schema, string table)
    {
        ArgumentNullException.ThrowIfNull(connection);

        // table_info leaves out the generated columns, and 1 is a hidden column of a virtual table
        var fields = connection.Query<FieldInfoSource>(PragmaTableRef("table_xinfo", schema, table))
            .Where(x => x.hidden != 1)
            .ToList();
        var primaryKeys = fields.Where(x => x.pk > 0).ToList();
        var hasIntegerPrimaryKey = primaryKeys.Count == 1 &&
            string.Equals(primaryKeys[0].type, "INTEGER", StringComparison.OrdinalIgnoreCase);
        // An INTEGER PRIMARY KEY aliases rowid only for ordinary rowid tables;
        // WITHOUT ROWID tables require the key value to be supplied on insert.
        var identityName = hasIntegerPrimaryKey && !IsWithoutRowId(connection, schema, table)
            ? primaryKeys[0].name
            : null;

        return fields.Select(x =>
        {
            var (size, scale) = ParseSize(x.type);
            return new FieldInfo
            {
                FieldName = x.name,
                DataType = x.type,
                Size = size,
                Scale = scale,
                IsNullable = x.notnull != 1,
                IsPrimaryKey = x.pk > 0,
                IsIdentity = x.name == identityName
            };
        });
    }

    /// <summary>
    /// Reads the size and the scale of a text, binary or decimal type, e.g. VARCHAR(50) or NUMERIC(10, 2), like the
    /// other providers, which don't have a size for the other types.
    /// </summary>
    private static (int Size, int Scale) ParseSize(string? type)
    {
        var start = type?.IndexOf('(') ?? -1;
        var end = start < 0 ? -1 : type!.IndexOf(')', start);
        if (end < 0)
            return default;

        var name = type![..start].Trim().ToUpperInvariant();
        var isDecimal = name is "DECIMAL" or "NUMERIC" or "NUMBER" or "MONEY";
        if (!isDecimal && !name.Contains("CHAR", StringComparison.Ordinal) && !name.Contains("BINARY", StringComparison.Ordinal))
            return default;

        var parts = type[(start + 1)..end].Split(',');
        if (!int.TryParse(parts[0], NumberStyles.Integer, CultureInfo.InvariantCulture, out var size))
            return default;

        return (size, isDecimal && parts.Length > 1 &&
            int.TryParse(parts[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out var scale) ? scale : 0);
    }

    private class ForeignKeySource
    {
#pragma warning disable IDE1006 // Naming Styles
        public int id { get; set; }
        public int seq { get; set; }
        public required string from { get; set; }
        public required string table { get; set; }
        public string? to { get; set; }
#pragma warning restore IDE1006 // Naming Styles
    }

    /// <inheritdoc/>
    public IEnumerable<ForeignKeyInfo> GetForeignKeys(IDbConnection connection, string? schema, string table)
    {
        ArgumentNullException.ThrowIfNull(connection);

        var primaryKeys = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
        var result = new List<ForeignKeyInfo>();
        foreach (var x in connection.Query<ForeignKeySource>(PragmaTableRef("foreign_key_list", schema, table)).ToList())
        {
            var to = x.to;
            if (string.IsNullOrEmpty(to))
            {
                // REFERENCES Parent, without a column, is the primary key of the parent
                if (!primaryKeys.TryGetValue(x.table, out var primaryKey))
                    primaryKeys[x.table] = primaryKey = [.. GetPrimaryKeyFields(connection, schema, x.table)];

                if (x.seq >= primaryKey.Count)
                    continue;

                to = primaryKey[x.seq];
            }

            result.Add(new ForeignKeyInfo
            {
                FKName = x.id.ToString(CultureInfo.InvariantCulture),
                FKColumn = x.from,
                PKTable = x.table,
                PKColumn = to
            });
        }

        return result;
    }

    private class IdentitySource
    {
#pragma warning disable IDE1006 // Naming Styles
        public int pk { get; set; }
        public required string name { get; set; }
        public string? type { get; set; }
#pragma warning restore IDE1006 // Naming Styles
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetIdentityFields(IDbConnection connection, string? schema, string table)
    {
        ArgumentNullException.ThrowIfNull(connection);

        var fields = connection.Query<IdentitySource>(PragmaTableRef("table_info", schema, table))
            .Where(x => x.pk > 0)
            .ToList();

        // A single INTEGER PRIMARY KEY aliases rowid only on ordinary rowid tables;
        // WITHOUT ROWID tables require the key value to be supplied on insert.
        if (fields.Count == 1 &&
            string.Equals(fields[0].type, "INTEGER", StringComparison.OrdinalIgnoreCase))
        {
            return IsWithoutRowId(connection, schema, table) ? [] : [fields[0].name];
        }

        // ROWID tables have an implicit rowid, WITHOUT ROWID tables don't.
        return IsWithoutRowId(connection, schema, table) ? [] : ["ROWID"];
    }

    private static bool IsWithoutRowId(IDbConnection connection, string? schema, string table)
    {
        var master = string.IsNullOrEmpty(schema) ? "sqlite_master"
            : "\"" + schema.Replace("\"", "\"\"") + "\".sqlite_master";
        var createSql = connection.Query<string>(
            "SELECT sql FROM " + master + " WHERE type = 'table' AND name = @tbl",
            new { tbl = table }).FirstOrDefault();
        return createSql is not null &&
            createSql.Contains("WITHOUT ROWID", StringComparison.OrdinalIgnoreCase);
    }

    private class PrimaryKeySource
    {
#pragma warning disable IDE1006 // Naming Styles
        public int pk { get; set; }
        public required string name { get; set; }
#pragma warning restore IDE1006 // Naming Styles
    }

    /// <inheritdoc/>
    public IEnumerable<string> GetPrimaryKeyFields(IDbConnection connection, string? schema, string table)
    {
        ArgumentNullException.ThrowIfNull(connection);

        return connection.Query<PrimaryKeySource>(PragmaTableRef("table_info", schema, table))
            .Where(x => x.pk > 0)
            .OrderBy(x => x.pk)
            .Select(x => x.name);
    }

    private class TableNameSource
    {
#pragma warning disable IDE1006 // Naming Styles
        public required string name { get; set; }
        public string? type { get; set; }
#pragma warning restore IDE1006 // Naming Styles
    }

    /// <inheritdoc/>
    public IEnumerable<TableName> GetTableNames(IDbConnection connection)
    {
        ArgumentNullException.ThrowIfNull(connection);

        return connection.Query<TableNameSource>(
                "SELECT name, type FROM sqlite_master WHERE (type='table' or type='view') " +
                "AND name NOT LIKE 'sqlite_%' " +
                "ORDER BY name")
            .Select(x => new TableName
            {
                Table = x.name,
                IsView = x.type == "view"
            });
    }
}
