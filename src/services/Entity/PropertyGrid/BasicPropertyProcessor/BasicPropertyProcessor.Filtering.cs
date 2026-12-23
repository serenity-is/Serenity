namespace Serenity.PropertyGrid;

public partial class BasicPropertyProcessor : PropertyProcessor
{
    private void SetFiltering(IPropertySource source, PropertyItem item)
    {
        var filterOnlyAttr = source.GetAttribute<FilterOnlyAttribute>();
        var filterableAttribute = source.GetAttribute<FilterableAttribute>();

        if (filterOnlyAttr != null && filterOnlyAttr.Value)
            item.FilterOnly = true;

        if (filterableAttribute != null && !filterableAttribute.Value)
            item.NotFilterable = true;

        if (item.NotFilterable == true)
            return;

        var quickFilterAttr = source.GetAttribute<QuickFilterAttribute>();
        if (quickFilterAttr != null)
        {
            item.QuickFilter = true;
            if (quickFilterAttr.Separator)
                item.QuickFilterSeparator = true;

            if (!string.IsNullOrEmpty(quickFilterAttr.CssClass))
                item.QuickFilterCssClass = quickFilterAttr.CssClass;

            if (quickFilterAttr.Pinned)
                item.QuickFilterPinned = true;
            
            if (quickFilterAttr.CascadeFrom != null)
                item.QuickFilterParams["cascadeFrom"] = quickFilterAttr.CascadeFrom;

            // only when set, as false turns off the option of the editor, e.g. a multiple lookup editor
            if (quickFilterAttr.GetMultiple() is bool multiple)
                item.QuickFilterParams["multiple"] = multiple;

            if (quickFilterAttr.GetCheckList() is bool checkList)
                item.QuickFilterParams["checkList"] = checkList;

            // only when set, as the grid decides whether the date quick filters of a property edit a range
            if (quickFilterAttr.GetRange() is bool range)
                item.QuickFilterParams["range"] = range;

            SetQuickFilterPlaceholder(source, quickFilterAttr, item);
        }

        var basedOnField = source.BasedOnField;
        if (basedOnField is not null &&
            filterableAttribute == null)
        {
            if (basedOnField.Flags.HasFlag(FieldFlags.DenyFiltering) ||
                basedOnField.Flags.HasFlag(FieldFlags.NotMapped))
            {
                item.NotFilterable = true;
            }
        }
        // no field that the service could filter by, e.g. the column of a button
        else if (filterableAttribute == null &&
            (source.GetAttribute<UnboundAttribute>() != null ||
             source.GetAttribute<NotMappedAttribute>() != null))
        {
            item.NotFilterable = true;
        }

        Field? idField;
        string? idFieldName;
        var filteringIdField = source.GetAttribute<FilteringIdFieldAttribute>();
        if (filteringIdField != null)
        {
            idFieldName = filteringIdField.Value;
            idField = basedOnField?.Fields.FindFieldByPropertyOrFieldName(idFieldName);
        }
        else
        {
            idFieldName = AutoDetermineIdField(basedOnField);

            idField = null;
            if (idFieldName != null)
            {
                idField = basedOnField!.Fields.FindFieldByPropertyOrFieldName(idFieldName);
                if (idField is null ||
                    (idField.TextualField != basedOnField!.PropertyName &&
                     idField.TextualField != basedOnField.Name))
                {
                    idField = null;
                    idFieldName = null;
                }
            }
        }

        var valueType = source.ValueType;

        var filteringTypeAttr = source.GetAttribute<FilteringTypeAttribute>() ??
            idField?.GetAttribute<FilteringTypeAttribute>();


        if (filteringTypeAttr == null)
        {
            var sourceEditorAttr = source.GetAttribute<EditorTypeAttribute>();
            var editorAttr = sourceEditorAttr ??
                idField?.GetAttribute<EditorTypeAttribute>();

            void copyParamsFromEditor(string[] keys)
            {
                var prm = new Dictionary<string, object?>();
                SetEditorParams(editorAttr, prm);
                if (editorAttr is ServiceLookupEditorBaseAttribute)
                    SetEditorOptions(sourceEditorAttr is not null ? source.GetAttributes<EditorOptionAttribute>() :
                        idField!.GetAttributes<EditorOptionAttribute>(), prm);
                SetServiceLookupParams(editorAttr, prm);
                foreach (var key in keys)
                {
                    if (prm.TryGetValue(key, out object? o))
                        item.FilteringParams[key] = o;
                }
            }

            if (idFieldName != null)
            {
                item.FilteringParams["idField"] = idFieldName;
                item.FilteringIdField = idFieldName;
            }

            if (editorAttr != null && !standardFilteringEditors.Contains(editorAttr.EditorType))
            {
                if (editorAttr is LookupEditorAttribute)
                {
                    item.FilteringType = "Lookup";
                    copyParamsFromEditor(lookupCopyToFilterParams);
                }
                else if (editorAttr is ServiceLookupEditorAttribute)
                {
                    item.FilteringType = "ServiceLookup";
                    copyParamsFromEditor(serviceLookupCopyToFilterParams);
                }
                else
                {
                    item.FilteringType = "Editor";
                    item.FilteringParams["editorType"] = editorAttr.EditorType;
                    item.FilteringParams["useLike"] = source.ValueType == typeof(string);
                    if (editorAttr is LookupEditorBaseAttribute leba &&
                        leba.Async == true)
                        item.FilteringParams["async"] = true;

                    // a custom lookup or service lookup editor with a template gets its lookup or service options,
                    // like a lookup or service lookup
                    if (GetEditorTemplate(editorAttr) is not null)
                    {
                        if (editorAttr is ServiceLookupEditorBaseAttribute)
                            copyParamsFromEditor(serviceLookupCopyToFilterParams);
                        else if (editorAttr is LookupEditorBaseAttribute)
                            copyParamsFromEditor(lookupCopyToFilterParams);
                    }
                }
            }
            else if (source.EnumType != null)
            {
                item.FilteringType = "Enum";
                item.FilteringParams["enumKey"] = EnumMapper.GetEnumTypeKey(source.EnumType);
            }
            else if (valueType == typeof(DateOnly))
                item.FilteringType = "Date";
            else if (valueType == typeof(DateTime))
            {
                if (basedOnField is not null &&
                    basedOnField is DateTimeField dtf &&
                    !dtf.DateOnly)
                {
                    item.FilteringType = "DateTime";
                }
                else
                    item.FilteringType = "Date";
            }
            else if (valueType == typeof(bool))
                item.FilteringType = "Boolean";
            else if (valueType == typeof(decimal) ||
                valueType == typeof(double) ||
                valueType == typeof(float))
            {
                item.FilteringType = "Decimal";
            }
            else if (valueType == typeof(long))
            {
                item.FilteringType = "Int64";
            }
            else if (valueType == typeof(int) ||
                valueType == typeof(short))
            {
                item.FilteringType = "Integer";
            }
            else
                item.FilteringType = "String";
        }
        else
        {
            item.FilteringType = filteringTypeAttr.FilteringType;
            filteringTypeAttr.SetParams(item.FilteringParams);

            if (item.FilteringType == "Editor")
            {
                if (!item.FilteringParams.ContainsKey("editorType"))
                {
                    var editorAttr = source.GetAttribute<EditorTypeAttribute>() ??
                        idField?.GetAttribute<EditorTypeAttribute>();

                    if (editorAttr != null)
                        item.FilteringParams["editorType"] = editorAttr.EditorType;
                }

                if (!item.FilteringParams.ContainsKey("useLike"))
                {
                    if (valueType == typeof(string))
                        item.FilteringParams["useLike"] = true;
                }
            }

            if (item.FilteringParams.TryGetValue("idField", out object? idFieldObj) && idFieldObj is string)
                item.FilteringIdField = (idFieldObj as string).TrimToNull();
            else
                item.FilteringIdField = idFieldName;
        }

        var displayFormatAttr = source.GetAttribute<DisplayFormatAttribute>();
        if (displayFormatAttr != null)
            item.FilteringParams["displayFormat"] = displayFormatAttr.Value;

        // the options of the property itself come before the ones of the ID field
        var filteringOptions = new Dictionary<string, object?>();
        SetOptions(source.GetAttributes<FilteringOptionAttribute>()
            .Concat(idField?.GetAttributes<FilteringOptionAttribute>() ?? [])
            .Select(x => (x.Key, (object?)x.Value)), filteringOptions);

        foreach (var (key, value) in filteringOptions)
        {
            if (key == "idField")
                item.FilteringIdField = (value as string) ?? item.FilteringIdField;

            item.FilteringParams[key] = value;
        }

        SetOptions(source.GetAttributes<QuickFilterOptionAttribute>()
            .Concat(idField?.GetAttributes<QuickFilterOptionAttribute>() ?? [])
            .Select(x => (x.Key, (object?)x.Value)), item.QuickFilterParams);
    }

    /// <summary>
    /// Sets the placeholder of the quick filter, see <see cref="QuickFilterAttribute.Placeholder"/>, as a local text key,
    /// which the client resolves, or as the text itself, when the property has no text key, e.g. its type has no columns
    /// or form script, like the placeholder of the property, see <see cref="SetPlaceholder"/>.
    /// </summary>
    private void SetQuickFilterPlaceholder(IPropertySource source, QuickFilterAttribute attr, PropertyItem item)
    {
        if (!string.IsNullOrEmpty(attr.PlaceholderKey))
        {
            item.QuickFilterParams["placeholder"] = attr.PlaceholderKey;
            return;
        }

        if (attr.Placeholder is null)
            return;

        // a placeholder text is never taken as a key, as the key has a property of its own
        item.QuickFilterParams["placeholder"] = GetLocalizableTextValue<QuickFilterAttribute>(source, attr.Placeholder,
            () => source.Name + "_QuickFilter_Placeholder", inferTextKey: false);
    }

    private static readonly string[] lookupCopyToFilterParams =
    [
        "lookupKey",
        "async"
    ];

    private static readonly string[] serviceLookupCopyToFilterParams =
    [
        "service",
        "idField",
        "textField",
        "pageSize",
        "sort",
        "columnSelection",
        "includeColumns",
        "excludeColumns",
        "includeDeleted",
        "capabilities",
        "quickSearchFields"
    ];

    private static readonly HashSet<string> standardFilteringEditors = new(StringComparer.OrdinalIgnoreCase)
    {
        "Date",
        "Serenity.Date",
        "DateTime",
        "Serenity.DateTime",
        "Boolean",
        "Serenity.Boolean",
        "Decimal",
        "Integer",
        "Serenity.Integer"
    };

}