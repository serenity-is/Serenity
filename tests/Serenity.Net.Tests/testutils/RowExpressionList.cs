using System.Text.RegularExpressions;

namespace Serenity.Testing;

/// <summary>
/// Checks the SQL expressions of the rows of an application and its packages for texts that only work in some databases, as the
/// tests usually run without the others.
/// </summary>
public static partial class RowExpressionList
{
    /// <summary>
    /// Finds the expressions with a column name that isn't in brackets, and the ones that write the alias of the table as "t0".
    /// PostgreSQL and Oracle look for a name without brackets in another case, or take it as a keyword, and MySQL can tell T0 from t0.
    /// </summary>
    /// <param name="rowTypes">The row types</param>
    public static IReadOnlyList<string> FindProblems(IEnumerable<Type> rowTypes)
    {
        var problems = new List<string>();
        foreach (var property in rowTypes.SelectMany(x => x.GetProperties(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)))
        {
            foreach (var attribute in property.GetCustomAttributes<BaseExpressionAttribute>(true))
            {
                var sql = QuotedText().Replace(attribute.Translate(SqlServer2012Dialect.Instance), "''");
                var name = $"{property.DeclaringType!.FullName}.{property.Name}";
                if (LowerCaseAlias().IsMatch(sql))
                    problems.Add($"{name}: write T0 instead of t0 in {sql}");
                if (NameWithoutBrackets().Match(sql) is { Success: true } match)
                    problems.Add($"{name}: put the column in brackets in {match.Value}");
            }
        }
        return problems;
    }

    [GeneratedRegex("'(?:[^']|'')*'")]
    private static partial Regex QuotedText();

    [GeneratedRegex(@"(?<![\w\]])t0\.")]
    private static partial Regex LowerCaseAlias();

    // a function of a schema, e.g. dbo.GetPrice(, has no brackets
    [GeneratedRegex(@"(?<![\w.@])(?:[A-Za-z_]\w*|\[\w+\])\.[A-Za-z_]\w*\b(?!\s*[(.])")]
    private static partial Regex NameWithoutBrackets();
}
