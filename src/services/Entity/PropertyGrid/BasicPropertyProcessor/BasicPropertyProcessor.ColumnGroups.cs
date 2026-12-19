namespace Serenity.PropertyGrid;

public partial class BasicPropertyProcessor : PropertyProcessor
{
    private ColumnGroupAttribute? columnGroupPrior;
    private readonly Dictionary<string, ColumnGroupInfo> columnGroups = [];

    private void SetColumnGroups(IPropertySource source, PropertyItem item)
    {
        var own = source.GetAttribute<ColumnGroupAttribute>();
        var attr = own ?? columnGroupPrior;
        if (attr is null)
            return;

        columnGroupPrior = attr.UntilNext ? attr : null;

        var paths = attr.GetPaths();
        if (paths.Count == 0)
            return;

        // the columns of a group have the same object, as any one of them can have its title, hint etc.
        item.ColumnGroups = [.. paths.Select(path =>
        {
            if (!columnGroups.TryGetValue(path, out var group))
            {
                columnGroups[path] = group = new()
                {
                    Id = path,
                    Title = GetLocalizableTextValue<ColumnGroupAttribute>(source, ColumnGroupAttribute.GetDefaultTitle(path),
                        () => ColumnGroupAttribute.GetTextKeySuffix(path), inferTextKey: false)
                };
            }

            return group;
        })];

        if (own is null)
            return;

        var last = item.ColumnGroups[^1];

        // an empty key is for a title that is not localized, e.g. one that is a name
        if (own.TextKey is { } textKey)
            last.Title = textKey.Length > 0 ? textKey : own.Title ?? ColumnGroupAttribute.GetDefaultTitle(last.Id);
        else if (!string.IsNullOrEmpty(own.Title))
        {
            last.Title = GetLocalizableTextValue<ColumnGroupAttribute>(source, own.Title,
                () => ColumnGroupAttribute.GetTextKeySuffix(last.Id), inferTextKey: false);
        }

        if (!string.IsNullOrEmpty(own.Hint))
        {
            last.Hint = GetLocalizableTextValue<ColumnGroupAttribute>(source, own.Hint,
                () => ColumnGroupAttribute.GetTextKeySuffix(last.Id) + ColumnGroupAttribute.HintSuffix, inferTextKey: false);
        }

        if (!string.IsNullOrEmpty(own.HeaderCssClass))
            last.HeaderCssClass = own.HeaderCssClass;
    }
}
