using Microsoft.Extensions.Options;

namespace Serenity.PropertyGrid;

/// <summary>
/// Basic property processor
/// </summary>
/// <param name="options">The options.</param>
public partial class BasicPropertyProcessor(IOptions<PropertyProcessorOptions>? options = null) : PropertyProcessor
{
    private readonly PropertyProcessorOptions options = options?.Value ?? new();

    /// <summary>
    /// Sets properties of a PropertyItem by analysing a property source
    /// </summary>
    /// <param name="source">The source.</param>
    /// <param name="item">The item.</param>
    public override void Process(IPropertySource source, PropertyItem item)
    {
        SetAlignment(source, item);
        SetAllowHide(source, item);
        SetCategory(source, item);
        SetCollapsible(source, item);
        SetColumnGroups(source, item);
        SetConditions(source, item);
        SetTab(source, item);
        SetCssClass(source, item);
        SetDefaultValue(source, item);
        SetEditLink(source, item);
        SetEditing(source, item);
        SetEditorAddons(source, item);
        SetEditorCssClass(source, item);
        SetFiltering(source, item);
        SetFocusable(source, item);
        SetFormatting(source, item);
        SetFormCssClass(source, item);
        SetGrouping(source, item);
        SetHideOnInsert(source, item);
        SetHideOnUpdate(source, item);
        SetHint(source, item);
        SetSkipOnLoad(source, item);
        SetSkipOnSave(source, item);
        SetInsertable(source, item);
        SetInsertPermission(source, item);
        SetPin(source, item);
        SetPlaceholder(source, item);
        SetReadOnly(source, item);
        SetReadPermission(source, item);
        SetRecordViews(source, item);
        SetRequired(source, item);
        SetResizable(source, item);
        SetRowSelectionColumn(source, item);
        SetRowActionsColumn(source, item);
        SetShowSelection(source, item);
        SetSorting(source, item);
        SetSummaryType(source, item);
        SetTabbable(source, item);
        SetTitle(source, item);
        SetUnbound(source, item);
        SetUpdatable(source, item);
        SetUpdatePermission(source, item);
        SetValidationRules(source, item);
        SetVisible(source, item);
        SetWidth(source, item);
    }

    /// <summary>
    /// Gets the priority.
    /// </summary>
    /// <value>
    /// The priority.
    /// </value>
    public override int Priority => 10;
}