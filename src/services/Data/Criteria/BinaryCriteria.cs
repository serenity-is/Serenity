namespace Serenity.Data;

/// <summary>
/// Binary criteria object, which has two operands and a operator.
/// </summary>
/// <seealso cref="BaseCriteria" />
public class BinaryCriteria : BaseCriteria
{
    private readonly BaseCriteria left;
    private readonly BaseCriteria right;
    private readonly CriteriaOperator op;

    /// <summary>
    /// Initializes a new instance of the <see cref="BinaryCriteria"/> class.
    /// </summary>
    /// <param name="left">The left operand.</param>
    /// <param name="op">The operator.</param>
    /// <param name="right">The right operand.</param>
    /// <exception cref="ArgumentNullException">
    /// Left or right operand is null.
    /// </exception>
    /// <exception cref="ArgumentOutOfRangeException">Operator is not a binary one.</exception>
    public BinaryCriteria(BaseCriteria left, CriteriaOperator op, BaseCriteria right)
    {
        ArgumentNullException.ThrowIfNull(left);
        ArgumentNullException.ThrowIfNull(right);

        if (op < CriteriaOperator.AND || op > CriteriaOperator.NotLike)
            throw new ArgumentOutOfRangeException(nameof(op));

        this.left = left;
        this.right = right;
        this.op = op;
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="BinaryCriteria"/> class
    /// with a LIKE escape character.
    /// </summary>
    /// <param name="left">The left operand.</param>
    /// <param name="op">The operator. Must be Like or NotLike when likeEscapeChar is set.</param>
    /// <param name="right">The right operand (the LIKE pattern).</param>
    /// <param name="likeEscapeChar">The LIKE escape character, appended as ESCAPE 'x'.
    /// Retained only when the pattern contains it, or a backslash, which is the escape character
    /// of MySQL and PostgreSQL without the clause; otherwise omitted as inert.</param>
    /// <exception cref="ArgumentNullException">
    /// Left or right operand is null.
    /// </exception>
    /// <exception cref="ArgumentOutOfRangeException">Operator is not a binary one.</exception>
    /// <exception cref="ArgumentException">LikeEscapeChar is set with an operator other than
    /// Like / NotLike, or the escape character itself is a LIKE wildcard (%, _),
    /// a quote, or not a printable ASCII character.</exception>
    public BinaryCriteria(BaseCriteria left, CriteriaOperator op, BaseCriteria right, char likeEscapeChar)
        : this(left, op, right)
    {
        if (op != CriteriaOperator.Like && op != CriteriaOperator.NotLike)
            throw new ArgumentException("LikeEscapeChar can only be used with Like / NotLike operators.", nameof(likeEscapeChar));

        if (likeEscapeChar == '%' || likeEscapeChar == '_' || likeEscapeChar == '\'')
            throw new ArgumentException("Escape character can't be a LIKE wildcard (%, _) or a quote.", nameof(likeEscapeChar));

        if (likeEscapeChar is < ' ' or > '~')
            throw new ArgumentException("Escape character must be a printable ASCII character.", nameof(likeEscapeChar));

        // Retain the escape char only when the pattern contains it; otherwise the
        // ESCAPE clause would be inert, so omit it to render (and serialize) exactly
        // like a plain Like. Unknown pattern shapes keep it (explicit intent wins), and
        // so does a backslash, which MySQL and Postgres take as an escape without it.
        var pattern = right;
        if (pattern is UpperFunctionCriteria upper &&
            upper.Arguments is { Length: 1 } args)
            pattern = args[0];

        if (pattern is not ValueCriteria { Value: string mask } ||
            mask.Contains(likeEscapeChar) ||
            mask.Contains('\\'))
            LikeEscapeChar = likeEscapeChar;
    }

    /// <summary>
    /// Converts the criteria to string in a string builder, 
    /// while adding its params to the target query.
    /// </summary>
    /// <param name="sb">The string builder.</param>
    /// <param name="query">The target query.</param>
    public override void ToString(StringBuilder sb, IQueryWithParams query)
    {
        if (op is CriteriaOperator.In or CriteriaOperator.NotIn &&
            right is ValueCriteria { Value: Array list })
        {
            AppendInList(sb, query, list);
            return;
        }

        var pattern = right;
        var escape = LikeEscapeChar;
        if (escape is char c && query.Dialect.ServerType is nameof(ServerType.Oracle) or nameof(ServerType.Firebird))
            pattern = RemoveNeedlessEscapes(right, c, ref escape);

        sb.Append('(');
        left.ToString(sb, query);
        sb.Append(opText[(int)op - (int)CriteriaOperator.AND]);
        pattern.ToString(sb, query);
        if (escape is char escapeChar)
        {
            // a backslash is also the escape character of a MySQL literal, so how to write it depends on the dialect
            if (escapeChar == '\\' && !ValueCriteria.CanBeLiteral(query, "\\"))
                sb.Append(" ESCAPE ").Append(ValueCriteria.AddParam(query, "\\").Name);
            else
            {
                sb.Append(" ESCAPE '");
                if (escapeChar == '\\' && query.Dialect.ServerType == nameof(ServerType.MySql))
                    sb.Append('\\');
                sb.Append(escapeChar);
                sb.Append('\'');
            }
        }
        sb.Append(')');
    }

    private void AppendInList(StringBuilder sb, IQueryWithParams query, Array list)
    {
        // no database but SQLite accepts an empty list
        if (list.Length == 0)
        {
            sb.Append(op == CriteriaOperator.In ? "(0=1)" : "(1=1)");
            return;
        }

        var partLength = query.Dialect.ServerType == nameof(ServerType.Oracle) ?
            ValueCriteria.MaxOracleListLength : list.Length;

        sb.Append('(');
        for (var start = 0; start < list.Length; start += partLength)
        {
            if (start > 0)
                sb.Append(op == CriteriaOperator.In ? " OR " : " AND ");

            left.ToString(sb, query);
            sb.Append(opText[(int)op - (int)CriteriaOperator.AND]);
            ValueCriteria.AppendList(sb, query, list, start, Math.Min(partLength, list.Length - start));
        }
        sb.Append(')');
    }

    /// <summary>
    /// Oracle and Firebird raise an error for an escape character that is not before a wildcard or
    /// itself, e.g. before a "[", which is only a wildcard in SQL Server.
    /// </summary>
    private static BaseCriteria RemoveNeedlessEscapes(BaseCriteria pattern, char escapeChar, ref char? escape)
    {
        var upper = pattern as UpperFunctionCriteria;
        if ((upper is null ? pattern : upper.Arguments[0]) is not ValueCriteria { Value: string mask })
            return pattern;

        var sb = new StringBuilder(mask.Length);
        var escapes = false;
        for (var i = 0; i < mask.Length; i++)
        {
            if (mask[i] == escapeChar && i + 1 < mask.Length)
            {
                var next = mask[++i];
                if (next == '%' || next == '_' || next == escapeChar)
                {
                    sb.Append(escapeChar);
                    escapes = true;
                }
                sb.Append(next);
                continue;
            }

            escapes |= mask[i] == escapeChar;
            sb.Append(mask[i]);
        }

        if (!escapes)
            escape = null;

        var result = new ValueCriteria(sb.ToString());
        return upper is null ? result : new UpperFunctionCriteria(result);
    }

    private static readonly string[] opText =
    [
        " AND ",
        " OR ",
        " XOR ",
        " = ",
        " != ",
        " > ",
        " >= ",
        " < ",
        " <= ",
        " IN ",
        " NOT IN ",
        " LIKE ",
        " NOT LIKE "
    ];

    /// <summary>
    /// Gets the operator.
    /// </summary>
    /// <value>
    /// The operator.
    /// </value>
    public CriteriaOperator Operator => op;

    /// <summary>
    /// Gets the left operand.
    /// </summary>
    /// <value>
    /// The left operand.
    /// </value>
    public BaseCriteria LeftOperand => left;

    /// <summary>
    /// Gets the right operand.
    /// </summary>
    /// <value>
    /// The right operand.
    /// </value>
    public BaseCriteria RightOperand => right;

    /// <summary>
    /// Gets the LIKE escape character, or null when no ESCAPE clause is rendered.
    /// Only set for Like / NotLike operators.
    /// </summary>
    /// <value>
    /// The escape character, or null.
    /// </value>
    public char? LikeEscapeChar { get; }
}