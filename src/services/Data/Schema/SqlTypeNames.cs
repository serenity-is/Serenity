namespace Serenity.Data.Schema;

/// <summary>
/// Finds the field types for the type names that the schema providers give.
/// </summary>
public static class SqlTypeNames
{
    private static readonly Dictionary<string, string> fieldTypes =
        new(StringComparer.OrdinalIgnoreCase)
        {
            { "bfile", "Stream" },
            { "bigint", "Int64" },
            { "binary_double", "Double" },
            { "binary_float", "Single" },
            { "bit", "Boolean" },
            { "blob sub_type 1", "String" },
            { "blob", "Stream" },
            { "boolean", "Boolean" },
            { "bytea", "Stream" },
            { "char", "String" },
            { "character varying", "String" },
            { "character", "String" },
            { "clob", "String" },
            { "date", "DateTime" },
            { "datetime", "DateTime" },
            { "datetime2", "DateTime" },
            { "datetimeoffset", "DateTimeOffset" },
            { "decimal", "Decimal" },
            { "double precision", "Double" },
            { "double", "Double" },
            { "doubleprecision", "Double" },
            { "float", "Double" },
            { "guid", "Guid" },
            { "int", "Int32" },
            { "int4", "Int32" },
            { "int8", "Int64" },
            { "integer", "Int32" },
            { "interval day to second", "TimeSpan" },
            { "interval year to month", "TimeSpan" },
            { "json", "String" },
            { "jsonb", "String" },
            { "long raw", "ByteArray" },
            { "long", "String" },
            { "longtext", "String" },
            { "mediumint", "Int32" },
            { "mediumtext", "String" },
            { "money", "Decimal" },
            { "nchar", "String" },
            { "nclob", "String" },
            { "ntext", "String" },
            { "number", "Decimal" },
            { "numeric", "Decimal" },
            { "nvarchar", "String" },
            { "nvarchar2", "String" },
            { "raw", "ByteArray" },
            { "real", "Single" },
            { "rowid", "String" },
            { "rowversion", "ByteArray" },
            { "smalldatetime", "DateTime" },
            { "smallint", "Int16" },
            { "text", "String" },
            { "time", "TimeSpan" },
            { "timestamp with local time zone", "DateTime" },
            { "timestamp with time zone", "DateTimeOffset" },
            { "timestamp without time zone", "DateTime" },
            { "timestamp", "DateTime" },
            { "tinyint", "Int16" },
            { "tinytext", "String" },
            { "uniqueidentifier", "Guid" },
            { "urowid", "String" },
            { "uuid", "Guid" },
            { "varbinary", "Stream" },
            { "varchar", "String" },
            { "varchar2", "String" },
            { "xmltype", "String" },
        };

    /// <summary>
    /// Returns the type of the field for a column, e.g. String for <c>varchar(50)</c>.
    /// </summary>
    /// <param name="sqlTypeName">The type of the column, with or without its length.</param>
    /// <param name="size">The size of the column.</param>
    /// <param name="dataType">The type of the value when its name is not the one of the field type.</param>
    /// <returns>The name of the field type without the Field suffix, which is Stream for an unknown type.</returns>
    public static string ToFieldType(string sqlTypeName, int size, out string? dataType)
    {
        dataType = null;
        var name = WithoutLength(sqlTypeName ?? "");

        if (IsRowVersion(name) ||
            (string.Equals(name, "varbinary", StringComparison.OrdinalIgnoreCase) && size > 0 && size <= 256))
        {
            dataType = "byte[]";
            return "ByteArray";
        }

        return fieldTypes.TryGetValue(name, out var fieldType) ? fieldType : "Stream";
    }

    /// <summary>
    /// Returns whether the type is the row version of SQL Server. Its provider doesn't use the older name of it, which
    /// is timestamp, as that is a date in the other databases.
    /// </summary>
    /// <param name="sqlTypeName">The type of the column.</param>
    public static bool IsRowVersion(string? sqlTypeName) =>
        string.Equals(sqlTypeName, "rowversion", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Gets the expression that reads a column as text, when its values can't be read, sorted or compared as they are, e.g. the ones
    /// of a <c>geography</c> column of SQL Server, which need another assembly, or an <c>xml</c> one.
    /// </summary>
    /// <param name="expression">The expression of the column, e.g. its quoted name with an alias.</param>
    /// <param name="sqlTypeName">The type of the column, as the schema provider gives it.</param>
    /// <param name="dialect">The dialect.</param>
    /// <returns>The expression, or null when the column can be read as it is.</returns>
    public static string? ToText(string expression, string? sqlTypeName, ISqlDialect dialect)
    {
        ArgumentNullException.ThrowIfNull(expression);
        ArgumentNullException.ThrowIfNull(dialect);

        var name = WithoutLength(sqlTypeName ?? "").ToLowerInvariant();
        return dialect.ServerType switch
        {
            nameof(ServerType.SqlServer) => name switch
            {
                "geography" or "geometry" or "hierarchyid" => expression + ".ToString()",
                "xml" or "json" or "ntext" or "text" => "CAST(" + expression + " AS NVARCHAR(MAX))",
                _ => null
            },
            nameof(ServerType.Postgres) => name switch
            {
                "json" or "jsonb" or "xml" or "inet" or "cidr" or "macaddr" or "macaddr8" or "bit" or "bit varying" or "tsvector" or
                "tsquery" or "point" or "line" or "lseg" or "box" or "path" or "polygon" or "circle" or "user-defined" =>
                    "CAST(" + expression + " AS TEXT)",
                _ => null
            },
            // equal to a text only when it is one itself
            nameof(ServerType.MySql) => name is "json" ? "CAST(" + expression + " AS CHAR)" : null,
            _ => null
        };
    }

    /// <summary>
    /// Removes the lengths, which may be in the middle, e.g. <c>TIMESTAMP(6) WITH TIME ZONE</c>.
    /// </summary>
    private static string WithoutLength(string sqlTypeName)
    {
        int start, end;
        while ((start = sqlTypeName.IndexOf('(')) >= 0 && (end = sqlTypeName.IndexOf(')', start)) >= 0)
            sqlTypeName = sqlTypeName[..start].TrimEnd() + sqlTypeName[(end + 1)..];

        return sqlTypeName.Trim();
    }
}
