using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Reporting;

/// <summary>
/// Contains methods to extract ReportColumns from other types.
/// </summary>
public static class ReportColumnConverter
{
    /// <summary>
    /// Gets an attribute of a member, which for a property is the one Serenity resolves, with the ones of the members of the
    /// interfaces it implements and of its combination attributes, as its property items have them.
    /// </summary>
    private static TAttribute? GetMemberAttribute<TAttribute>(MemberInfo member) where TAttribute : Attribute
    {
        return member is PropertyInfo property ? property.GetPropertyAttribute<TAttribute>() : member.GetCustomAttribute<TAttribute>();
    }

    private static ReportColumn FromMember(MemberInfo member, Type dataType,
        Field? baseField, ITextLocalizer localizer)
    {
        ArgumentNullException.ThrowIfNull(member);

        var result = new ReportColumn
        {
            Name = member.Name
        };
        var displayAttr = GetMemberAttribute<DisplayNameAttribute>(member);
        if (displayAttr != null)
        {
            var resolved = LocalText.ResolveFromAttribute(displayAttr,
                displayAttr.DisplayName, defaultKey: null);
            result.Title = resolved.Key is string key ?
                localizer.TryGet(key) ?? resolved.Text ?? key : resolved.Text;
        }

        var sizeAttr = GetMemberAttribute<SizeAttribute>(member);
        if (sizeAttr != null && sizeAttr.Value != 0)
            result.Width = sizeAttr.Value;

        var formatAttr = GetMemberAttribute<DisplayFormatAttribute>(member);
        if (formatAttr != null)
            result.Format = formatAttr.Value;
        else
        {
            var dtf = baseField as DateTimeField;
            if (dtf is not null && !dtf.DateOnly)
            {
                result.Format = DateHelper.CurrentDateTimeFormat.Replace(":ss", "", StringComparison.Ordinal);
            }
            else if (dtf is not null ||
                dataType == typeof(DateTime) ||
                dataType == typeof(DateTime?))
            {
                result.Format = DateHelper.CurrentDateFormat;
            }
        }

        if (baseField is not null)
        {
            result.Title ??= baseField.GetTitle(localizer);

            if (result.Width == null && baseField is StringField && baseField.Size != 0)
                result.Width = baseField.Size;
        }

        result.DataType = dataType;

        var optionsAttr = GetMemberAttribute<ReportColumnOptionsAttribute>(member);
        if (optionsAttr != null)
        {
            result.Kind = optionsAttr.Kind;
            result.Total = optionsAttr.Total;
            result.Link = optionsAttr.Link;
            result.Tone = optionsAttr.Tone;
        }

        return result;
    }

    /// <summary>
    /// Extracts a report column from a <see cref="FieldInfo"/>
    /// </summary>
    /// <param name="field">The field object</param>
    /// <param name="localizer">Text localizer</param>
    /// <param name="baseField">Base field object</param>
    public static ReportColumn FromFieldInfo(FieldInfo field, ITextLocalizer localizer, Field? baseField = null)
    {
        ArgumentNullException.ThrowIfNull(field);
        return FromMember(field, field.FieldType, baseField, localizer);
    }

    /// <summary>
    /// Extracts a report column from a <see cref="PropertyInfo"/>
    /// </summary>
    /// <param name="property">The property object</param>
    /// <param name="localizer">Text localizer</param>
    /// <param name="baseField">Base field object</param>
    public static ReportColumn FromPropertyInfo(PropertyInfo property, ITextLocalizer localizer, Field? baseField = null)
    {
        ArgumentNullException.ThrowIfNull(property);
        return FromMember(property, property.PropertyType, baseField, localizer);
    }

    /// <summary>
    /// Extracts list of report columns from a type, which is usually a Columns type.
    /// </summary>
    /// <param name="objectType">The columns type</param>
    /// <param name="serviceProvider">Service provider</param>
    /// <param name="localizer">Text localizer</param>
    public static List<ReportColumn> ObjectTypeToList(Type objectType, 
        IServiceProvider serviceProvider, ITextLocalizer localizer)
    {
        var list = new List<ReportColumn>();

        IRow? basedOnRow = null;
        var basedOnRowAttr = objectType.GetCustomAttribute<BasedOnRowAttribute>();
        if (basedOnRowAttr != null)
            basedOnRow = Activator.CreateInstance(basedOnRowAttr.RowType) as IRow;

        foreach (MemberInfo member in objectType.GetMembers(BindingFlags.Instance | BindingFlags.Public))
        {
            var fieldInfo = member as FieldInfo;
            var propertyInfo = member as PropertyInfo;
            if (fieldInfo == null &&
                propertyInfo == null)
                continue;

            if (GetMemberAttribute<IgnoreUIFieldAttribute>(member) != null ||
                GetMemberAttribute<TransformIgnoreAttribute>(member) != null)
                continue;

            Field? baseField;
            if (basedOnRow != null)
            {
                var name = ((MemberInfo?)fieldInfo ?? propertyInfo)!.Name;
                baseField = basedOnRow.FindFieldByPropertyOrFieldName(name);
            }
            else
            {
                baseField = null;
            }

            ReportColumn column;
            if (fieldInfo != null)
                column = FromFieldInfo(fieldInfo, localizer, baseField);
            else
                column = FromPropertyInfo(propertyInfo!, localizer, baseField);

            var cellDecorator = GetMemberAttribute<CellDecoratorAttribute>(member);
            if (cellDecorator != null)
            {
                var decorator = (ICellDecorator)ActivatorUtilities.CreateInstance(
                    serviceProvider, cellDecorator.DecoratorType);
                column.Decorator = decorator;
            }

            list.Add(column);
        }

        return list;
    }

    /// <summary>
    /// Extracts a report column from a <see cref="Field"/> object.
    /// </summary>
    /// <param name="field">The field object</param>
    /// <param name="localizer">Text localizer</param>
    /// <returns>The extracted report column.</returns>
    public static ReportColumn FromField(Field field, ITextLocalizer localizer)
    {
        var column = new ReportColumn
        {
            Name = field.Name,
            Title = field.GetTitle(localizer)
        };

        if (field is StringField)
            if (field.Size != 0)
                column.Width = field.Size;

        return column;
    }

    /// <summary>
    /// Extracts report columns from an entity type (<see cref="IRow"/>)
    /// </summary>
    /// <param name="instance">The row instance</param>
    /// <param name="localizer">Text localizer</param>
    public static List<ReportColumn> EntityTypeToList(IRow instance, ITextLocalizer localizer)
    {
        var list = new List<ReportColumn>();

        foreach (var field in instance.GetFields())
        {
            list.Add(FromField(field, localizer));
        }

        return list;
    }
}