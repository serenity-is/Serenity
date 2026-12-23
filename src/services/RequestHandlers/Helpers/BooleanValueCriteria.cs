namespace Serenity.Services;

/// <summary>
/// The value of a boolean column in a criteria. It is the number 0 or 1, which works for the bit and numeric columns
/// used for booleans. PostgreSQL can't compare a boolean column with a number, so it is an untyped literal there, which
/// works for both the boolean and numeric columns.
/// </summary>
/// <param name="value">The value</param>
internal sealed class BooleanValueCriteria(bool value) : ValueCriteria(value ? 1 : 0)
{
    private readonly bool value = value;

    /// <inheritdoc/>
    public override void ToString(StringBuilder sb, IQueryWithParams query)
    {
        if (query?.Dialect?.ServerType == nameof(ServerType.Postgres))
            sb.Append(value ? "'1'" : "'0'");
        else
            base.ToString(sb, query!);
    }
}
