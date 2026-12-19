namespace Serenity.Localization;

/// <summary>
/// Registers the local texts of the groups of columns that are defined by <see cref="ColumnGroupAttribute"/>.
/// </summary>
public static class ColumnGroupLocalTextRegistration
{
    /// <summary>
    /// Adds the texts of the groups that a column is in. A group without a title gets its name, unless it already has a text, as any other
    /// column of the group can have the title.
    /// </summary>
    /// <param name="registry">The registry to add the texts to.</param>
    /// <param name="languageID">The language of the texts.</param>
    /// <param name="attribute">The attribute of the column.</param>
    /// <param name="textPrefix">The prefix of the implied keys, e.g. <c>Columns.Northwind.Order.</c></param>
    public static void AddColumnGroupTexts(this ILocalTextRegistry registry, string languageID,
        ColumnGroupAttribute attribute, string textPrefix)
    {
        if (registry is null)
            throw new ArgumentNullException(nameof(registry));

        if (attribute is null)
            throw new ArgumentNullException(nameof(attribute));

        void addDefault(string key, string path)
        {
            if (registry.TryGet(languageID, key, false) is null)
                registry.Add(languageID, key, ColumnGroupAttribute.GetDefaultTitle(path));
        }

        var paths = attribute.GetPaths();
        for (var i = 0; i < paths.Count; i++)
        {
            var impliedKey = textPrefix + ColumnGroupAttribute.GetTextKeySuffix(paths[i]);
            if (i < paths.Count - 1)
            {
                addDefault(impliedKey, paths[i]);
                continue;
            }

            if (!string.IsNullOrEmpty(attribute.Hint))
                registry.Add(languageID, impliedKey + ColumnGroupAttribute.HintSuffix, attribute.Hint);

            // a title with an empty key is shown as it is
            if (attribute.TextKey == "")
                continue;

            var key = attribute.TextKey ?? impliedKey;
            if (!string.IsNullOrEmpty(attribute.Title))
                registry.Add(languageID, key, attribute.Title);
            else
                addDefault(key, paths[i]);
        }
    }
}
