namespace Serenity.Data.Mapping;

/// <summary>
/// DatePart expression attribute
/// </summary>
/// <remarks>
/// Creates a new instance
/// </remarks>
/// <param name="expression">An expression that returns a date value</param>
/// <param name="part">Datepart like "year", "month" etc.</param>
/// <exception cref="ArgumentNullException">One of expressions is null</exception>
public class DatePartAttribute(DateParts part, object expression) : BaseExpressionAttribute
{
    private static string ToSqliteSpecifier(DateParts datePart)
    {
        return datePart switch
        {
            DateParts.Year => "%Y",
            DateParts.Month => "%m",
            DateParts.Day => "%d",
            DateParts.Hour => "%H",
            DateParts.Minute => "%M",
            DateParts.Second => "%S",
            _ => throw new ArgumentOutOfRangeException(nameof(datePart))
        };
    }

    /// <inheritdoc/>
    public override string Translate(ISqlDialect dialect)
    {
        string datePart = Enum.GetName<DateParts>(Part)!.ToUpperInvariant();
        string expression = ToString(Expression, dialect);

        // Firebird can't determine the type of a parameter from EXTRACT
        if (dialect.ServerType == nameof(ServerType.Firebird) && IsParameter(expression))
            expression = "CAST(" + expression + " AS TIMESTAMP)";

        // the date type of Oracle has a time, but EXTRACT only takes it from a timestamp
        if (dialect.ServerType == nameof(ServerType.Oracle) &&
            Part is (DateParts.Hour or DateParts.Minute or DateParts.Second))
            expression = "CAST(" + expression + " AS TIMESTAMP)";

        // the second has fractions in these
        if (Part == DateParts.Second && dialect.ServerType is
            nameof(ServerType.Oracle) or nameof(ServerType.Postgres) or nameof(ServerType.Firebird))
            return "FLOOR(EXTRACT(SECOND FROM " + expression + "))";

        return dialect.ServerType switch
        {
            nameof(ServerType.MySql) or
            nameof(ServerType.Oracle) or
            nameof(ServerType.Postgres) or
            nameof(ServerType.Firebird) =>
                "EXTRACT(" + datePart + " FROM " + expression + ")",

            nameof(ServerType.Sqlite) =>
                "CAST(STRFTIME('" + ToSqliteSpecifier(Part) + "', " +
                    expression + ") AS INTEGER)",

            _ => "DATEPART(" + datePart + ", " + expression + ")"
        };
    }

    /// <summary>
    /// Date part.
    /// </summary>
    public DateParts Part { get; } = part;

    /// <summary>
    /// Date expression.
    /// </summary>
    public object Expression { get; } = expression ?? throw new ArgumentNullException(nameof(expression));
}