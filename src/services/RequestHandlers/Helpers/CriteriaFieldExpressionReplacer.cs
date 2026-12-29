using System.Collections;
using System.Diagnostics.CodeAnalysis;
using System.Numerics;

namespace Serenity.Data;

/// <summary>
/// Converts field names in a criteria to their
/// corresponding SQL field expressions.
/// </summary>
/// <remarks>
/// Initializes a new instance of the class.
/// </remarks>
/// <param name="row">The row instance</param>
/// <param name="permissions">Permission service</param>
/// <param name="lookupAccessMode">Use lookup access mode.
/// In the lookup access mode only the lookup fields can be
/// used in the filter. Default is false.</param>
/// <param name="dialect">Optional dialect</param>
/// <param name="toCriteria">Optional field to criteria converter</param>
/// <param name="allowFilterField">Optional field filter validator. If provided, it will be used to determine if a field can be filtered
/// instead of the default logic using see <see cref="permissions"/> argument.</param>
/// <exception cref="ArgumentNullException"><paramref name="row"/> or <paramref name="permissions"/> is <c>null</c>.</exception>
public class CriteriaFieldExpressionReplacer(IRow row, IPermissionService permissions,
    bool lookupAccessMode = false, ISqlDialect? dialect = null, Func<IField, BaseCriteria>? toCriteria = null,
    Func<Field, bool>? allowFilterField = null) : SafeCriteriaValidator
{
    private readonly IPermissionService permissions = permissions ?? throw new ArgumentNullException(nameof(permissions));
    private readonly bool lookupAccessMode = lookupAccessMode;
    private readonly Func<Field, bool>? allowFilterField = allowFilterField;

    /// <summary>
    /// Gets the row instance.
    /// </summary>
    protected IRow Row { get; private set; } = row ?? throw new ArgumentNullException(nameof(row));

    /// <summary>
    /// Gets the dialect passed in or the default dialect.
    /// </summary>
    protected ISqlDialect Dialect { get; } = dialect ?? SqlSettings.DefaultDialect;

    /// <summary>
    /// Visits the criteria for conversion and returns
    /// a processed criteria containing replaced field
    /// expressions.
    /// </summary>
    /// <param name="criteria">The criteria</param>
    [return: NotNullIfNotNull(nameof(criteria))]
    public BaseCriteria? Process(BaseCriteria? criteria)
    {
        return Visit(criteria);
    }

    /// <summary>
    /// Virtual method to check if a Field can be filtered.
    /// </summary>
    /// <param name="field">Field instance</param>
    protected virtual bool CanFilterField(Field field)
    {
        if (field.Flags.HasFlag(FieldFlags.NotMapped))
            return false;

        if (allowFilterField is not null)
            return allowFilterField(field);

        return IsFieldFilterAllowed(field, permissions, lookupAccessMode, Row);
    }

    /// <summary>
    /// Returns whether filtering a field is allowed by its flags and permissions.
    /// </summary>
    /// <param name="field">The field to check.</param>
    /// <param name="permissions">The permission service.</param>
    /// <param name="lookupAccessMode">Whether lookup access mode is enabled.</param>
    /// <param name="row">Optional row instance, used to detect IPasswordRow sensitive fields.</param>
    /// <returns>True if filtering the field is allowed.</returns>
    public static bool IsFieldFilterAllowed(Field field, IPermissionService permissions,
        bool lookupAccessMode = false, IRow? row = null)
    {
        if (field.Flags.HasFlag(FieldFlags.DenyFiltering))
            return false;

        if (field.MinSelectLevel == SelectLevel.Never)
            return false;

        if (field.ReadPermission != null &&
            !permissions.HasPermission(field.ReadPermission))
            return false;

        if ((field.ReadPermission == null || field.IsReadPermissionInherited) &&
            lookupAccessMode &&
            !field.IsLookup)
            return false;

        // RowFieldsBase protects potentially sensitive fields by name, but IPasswordRow
        // fields may have arbitrary names, so deny them here too unless explicitly annotated.
        if (EntityFieldExtensions.IsSensitiveFieldBasedOnInterfaces(field, row) &&
            field.GetAttribute<MinSelectLevelAttribute>() == null)
            return false;

        return true;
    }

    /// <summary>
    /// Finds a field by its property name or field name
    /// </summary>
    /// <param name="expression">The property name or field name</param>
    protected virtual Field? FindField(string expression)
    {
        return Row.FindFieldByRequestName(expression);
    }

    /// <summary>
    /// Converts field to criteria
    /// </summary>
    /// <param name="field">Field</param>
    protected virtual BaseCriteria ToCriteria(IField field)
    {
        return toCriteria != null ? toCriteria(field) : new Criteria(field);
    }

    /// <inheritdoc/>
    protected override BaseCriteria VisitCriteria(Criteria criteria)
    {
        if (string.IsNullOrEmpty(criteria.Expression))
            throw new ValidationError("InvalidCriteriaField", null,
                $"Empty criteria field name is not allowed in {Row.GetType().Name}!");

        var result = base.VisitCriteria(criteria);

        if (result is Criteria critResult)
        {
            var field = FindField(critResult.Expression) ?? throw new ValidationError("InvalidCriteriaField", critResult.Expression,
                    string.Format("'{0}' criteria field is not found in {1}!", critResult.Expression, Row.GetType().Name));
            if (!CanFilterField(field))
            {
                throw new ValidationError("CantFilterField", critResult.Expression,
                    string.Format("Can't filter on field '{0}' in {1}!", critResult.Expression, Row.GetType().Name));
            }

            return ToCriteria(field);
        }

        return result;
    }

    private bool ShouldConvertValues(BinaryCriteria criteria, [MaybeNullWhen(false)] out Field field, out object? value)
    {
        field = null;
        value = null;

        if (criteria is null ||
            criteria.Operator < CriteriaOperator.EQ ||
            criteria.Operator > CriteriaOperator.NotIn)
            return false;

        if (criteria.LeftOperand is not Criteria left)
            return false;

        field = FindField(left.Expression);
        if (field is null)
            return false;

        if (field is StringField)
            return false;

        if (criteria.RightOperand is not ValueCriteria right)
            return false;

        value = right.Value;
        return value != null;
    }

    private bool ShouldHandleLikeCriteria(BinaryCriteria? criteria)
    {
        return Dialect.IsLikeCaseSensitive &&
            criteria is not null &&
            (criteria.Operator == CriteriaOperator.Like ||
             criteria.Operator == CriteriaOperator.NotLike) &&
             criteria.RightOperand is ValueCriteria right &&
             right.Value is string &&
             criteria.LeftOperand is Criteria left &&
             left.Expression is string expression &&
             FindField(expression) is StringField;
    }

    private static bool IsNumber(object? value) => value is int or long or double or decimal or BigInteger or
        short or byte or sbyte or ushort or uint or ulong or float;

    private static object? NumberToString(object? value) =>
        IsNumber(value) ? Convert.ToString(value, CultureInfo.InvariantCulture) : value;

    /// <inheritdoc/>
    protected override BaseCriteria VisitBinary(BinaryCriteria criteria)
    {
        // a text that looks like a date must stay a text for a string field
        if (criteria is { LeftOperand: Criteria text, RightOperand: ValueCriteria { RawValue: { } raw } rawSource } &&
            !ReferenceEquals(raw, rawSource.Value) &&
            FindField(text.Expression) is StringField)
        {
            var rawCriteria = new ValueCriteria(raw);
            criteria = criteria.LikeEscapeChar is char escape
                ? new BinaryCriteria(text, criteria.Operator, rawCriteria, escape)
                : new BinaryCriteria(text, criteria.Operator, rawCriteria);
        }

        // a database would convert the texts of all records to compare them with a number
        if (criteria is { Operator: >= CriteriaOperator.EQ and <= CriteriaOperator.NotIn,
                LeftOperand: Criteria textField, RightOperand: ValueCriteria { Value: { } number } } &&
            (IsNumber(number) || (number is Array numbers && numbers.Cast<object?>().Any(IsNumber))) &&
            FindField(textField.Expression) is StringField)
        {
            criteria = new BinaryCriteria(textField, criteria.Operator, new ValueCriteria(number is Array items ?
                items.Cast<object?>().Select(NumberToString).ToArray() : NumberToString(number)));
        }

        if (ShouldHandleLikeCriteria(criteria))
        {
            var left = new UpperFunctionCriteria(Visit(criteria.LeftOperand)!);
            var right = new UpperFunctionCriteria(Visit(criteria.RightOperand)!);
            return criteria.LikeEscapeChar is char escapeChar
                ? new BinaryCriteria(left, criteria.Operator, right, escapeChar)
                : new BinaryCriteria(left, criteria.Operator, right);
        }

        if (ShouldConvertValues(criteria, out Field? field, out object? value))
        {
            var left = Visit(criteria.LeftOperand)!;
            Visit(criteria.RightOperand);

            try
            {
                var str = value as string;
                if (str == null && value is IEnumerable enumerable)
                {
                    var values = new List<object?>();
                    foreach (var v in enumerable)
                        values.Add(field.ToSqlValue(field.ConvertValue(v, CultureInfo.InvariantCulture)));

                    return new BinaryCriteria(left, criteria.Operator, new ValueCriteria(values));
                }

                if (str == null || str.Length != 0)
                {
                    value = field.ToSqlValue(field.ConvertValue(value, CultureInfo.InvariantCulture));
                    return new BinaryCriteria(left, criteria.Operator, new ValueCriteria(value));
                }
            }
            catch
            {
                // swallow exceptions for backward compatibility
            }
        }

        return base.VisitBinary(criteria);
    }

}