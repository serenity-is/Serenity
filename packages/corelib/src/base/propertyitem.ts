import { registerEnum } from "./system";

/**
 * Aggregation type used for grid / grouping summaries.
 * Controls how a column's values are aggregated in group headers or footers.
 */
export enum SummaryType {
    /** Summaries are disabled for the column. */
    Disabled = -1,
    /** No summary. */
    None = 0,
    /** Sum of values. */
    Sum = 1,
    /** Average of values. */
    Avg = 2,
    /** Minimum value. */
    Min = 3,
    /** Maximum value. */
    Max = 4
}

registerEnum(SummaryType, 'Serenity.SummaryType');

/**
 * Callback that augments an editor with additional UI alongside the editor element.
 * Used via {@link PropertyItem.editorAddons} to inject buttons or custom fragments.
 * @param props - Context supplied to the addon.
 * @param props.propertyItem - Metadata for the field the editor belongs to, if available.
 * @param props.editorElement - Root DOM element of the editor.
 * @param props.documentFragment - Optional document fragment the addon can attach to when the editor is rendered inside a fragment.
 * @returns Void; the addon is expected to manipulate the DOM directly.
 */
export type EditorAddon = (props: { propertyItem?: PropertyItem, editorElement: HTMLElement, documentFragment?: DocumentFragment }) => void;

/**
 * A condition on the value of another field of a form, which a field is shown, made read only or required by,
 * see {@link PropertyItem.visibleWhen}, {@link PropertyItem.readOnlyWhen} and {@link PropertyItem.requiredWhen}.
 */
export interface PropertyCondition {
    /** The name of the field whose value is checked. */
    field: string;
    /**
     * The values that meet the condition, any of which the field can have, compared as text, e.g. `2` and `"2"`, and
     * a list value matches when any of its items does. Without values, the condition is met when the field has a value,
     * i.e. one that is not null, an empty string, an empty list or false.
     */
    values?: any[];
    /** Whether the condition is the opposite, e.g. met when the field has none of the values, or has no value. */
    isNot?: boolean;
}

/**
 * A validation rule of a field as the server sends it, from a validation attribute of its property, e.g. ValidateRange,
 * which is checked by the rule of the same name registered with {@link registerValidationRule}.
 */
export interface ClientValidationRule {
    /** The name of the rule, e.g. `range`. */
    rule: string;
    /** The parameters of the rule, e.g. `[1, 10]` for a range. */
    params?: any;
    /** The local text key of the message, used when it has a text. */
    textKey?: string;
    /** The message as it is, used when there is no text of the key. The default message of the rule is used without both. */
    message?: string;
}

/**
 * A group of columns that the column of a {@link PropertyItem} is in, see {@link PropertyItem.columnGroups}.
 */
export interface ColumnGroupInfo {
    /** The id of the group, which is its path, e.g. `"2026/Q1"`. Adjacent columns whose groups have the same id share the header. */
    id?: string;
    /** The title of the group, or its local text key. */
    title?: string;
    /** The tooltip of the header of the group, or its local text key. */
    hint?: string;
    /** CSS class for the header of the group. */
    headerCssClass?: string;
}

/**
 * A record view of a {@link PropertyItem}, see {@link PropertyItem.recordViews}.
 */
export interface RecordViewInfo {
    /** The key of the view type, e.g. `"MyProject.Northwind.CustomerHoverCard"`. */
    type: string;
    /** Where the view is shown, e.g. `"trigger"` for a popup that the value opens; `"trigger"` when not set. */
    placement?: string;
    /** The options of the view, including the `idField` that has the id of its record. */
    params?: { [key: string]: any };
}

/**
 * Describes a single field / column / form property as returned by server-side metadata.
 * Drives form generation, grid columns, editors, formatters and filtering. Each
 * property corresponds to a row field or an unbound UI field.
 */
export interface PropertyItem {
    /** Field / property key (usually the row field name). */
    name: string;
    /** Display title / column header / form label. Falls back to `name` when omitted. */
    title?: string;
    /** Tooltip / hint shown on hover or beside the label. */
    hint?: string;
    /** Placeholder text for the editor input. */
    placeholder?: string;
    /** Editor type key (e.g. `"String"`, `"Date"`) or a constructor / lazy import for a custom editor. */
    editorType?: string | { new(props?: any): any } | PromiseLike<{ new(props?: any): any }>;
    /** Options passed to the editor constructor. */
    editorParams?: any;
    /** Addons rendered alongside the editor (e.g. buttons). Each entry specifies a type key or {@link EditorAddon} callback and optional params. */
    editorAddons?: { type: string | EditorAddon, params?: any }[];
    /** Extra CSS class(es) applied to the editor element. */
    editorCssClass?: string;
    /** Category group shown as a collapsible section in forms. */
    category?: string;
    /** Whether the {@link category} section can be collapsed. */
    collapsible?: boolean;
    /** Whether the category starts collapsed. Only meaningful when {@link collapsible} is true. */
    collapsed?: boolean;
    /** Tab name the field belongs to when the form uses tabs. */
    tab?: string;
    /** CSS class applied to the grid cell / column. */
    cssClass?: string;
    /** CSS class applied to the column header. */
    headerCssClass?: string;
    /** The groups of columns that the column is in, from the outermost one, from the `ColumnGroupAttribute` of the property. */
    columnGroups?: ColumnGroupInfo[];
    /** CSS class applied to the form field container (`<div class="field">`). */
    formCssClass?: string;
    /** Maximum string length for validation. */
    maxLength?: number;
    /** Whether a value is required. */
    required?: boolean;
    /** Whether the field can be set on insert. When false the field is read-only during creation. */
    insertable?: boolean;
    /** Permission key required to set the field on insert. */
    insertPermission?: string;
    /** Hides the field in insert (create) mode. */
    hideOnInsert?: boolean;
    /** Whether the field can be updated after creation. */
    updatable?: boolean;
    /** Permission key required to update the field. */
    updatePermission?: string;
    /** Hides the field in update (edit) mode. */
    hideOnUpdate?: boolean;
    /** Whether the field is read-only in the UI (still submitted unless {@link skipOnSave} is set). */
    readOnly?: boolean;
    /** Permission key required to read / view the field. Clients may hide the field when the user lacks it. */
    readPermission?: string;
    /** When true the field is not populated on load (e.g. sensitive data). */
    skipOnLoad?: boolean;
    /** When true the field value is not sent back on save. */
    skipOnSave?: boolean;
    /** True for unbound fields that do not map to a row column (e.g. calculated UI-only fields). */
    unbound?: boolean;
    /** @deprecated use {@link skipOnSave} instead — kept for backward compatibility. */
    oneWay?: boolean;
    /** Default value applied to new records / empty editors. */
    defaultValue?: any;
    /** Whether the field supports per-language values (requires Localizations). */
    localizable?: boolean;
    /** Whether the column / field is visible by default. Hidden columns can still be shown via column picker. */
    visible?: boolean;
    /** Conditions on other fields that must all be met for the field to be visible in forms. They only hide, never show a field hidden otherwise. */
    visibleWhen?: PropertyCondition[];
    /** Whether the value of the field is saved as empty while a condition hides it in forms, instead of being kept. */
    clearWhenHidden?: boolean;
    /** Conditions on other fields that make the field read only in forms when they are all met. */
    readOnlyWhen?: PropertyCondition[];
    /** Conditions on other fields that make the field required in forms when they are all met. */
    requiredWhen?: PropertyCondition[];
    /** Validation rules the forms check for the field, from its validation attributes on the server, e.g. a range. */
    validationRules?: ClientValidationRule[];
    /** Whether the user is allowed to hide the column via the column picker. */
    allowHide?: boolean;
    /** Whether the column can receive focus / be navigated via keyboard. */
    focusable?: boolean;
    /** Formatter type key or constructor / lazy import used to render the cell value. */
    formatterType?: string | { new(props?: any): { format(ctx: any): string } } | PromiseLike<{ new(props?: any): { format(ctx: any): string } }>;
    /** Options passed to the formatter. */
    formatterParams?: any;
    /** Display format string (e.g. date / number format) consumed by the formatter. */
    displayFormat?: string;
    /** Horizontal alignment for the column (`"left" | "center" | "right"` or similar). */
    alignment?: string;
    /** Pin / freeze the column to the start (left) or end (right) of the grid, or `true` for start. */
    pin?: "start" | "end" | boolean;
    /** Preferred column width in pixels. */
    width?: number;
    /** True when {@link width} was explicitly set (vs. auto-calculated). */
    widthSet?: boolean;
    /** Minimum column width in pixels. */
    minWidth?: number;
    /** Maximum column width in pixels. */
    maxWidth?: number;
    /**
     * How the column takes part when the columns are fit to the width of the grid, see `Column.fit`. By its data type
     * when it is empty.
     */
    fit?: "flexible" | "rigid" | "manual";
    /** Ratio of its width that the column shrinks to at most while it is fit, instead of the limit of the grid. */
    minFitRatio?: number;
    /** Ratio of its width that the column grows to at most while it is fit, instead of the limit of the grid. */
    maxFitRatio?: number;
    /** Width of the form label for this field (e.g. `"150px"`). */
    labelWidth?: string;
    /** Whether the column is user-resizable. */
    resizable?: boolean;
    /** Whether to show a selection checkbox column behavior for this column. */
    showSelection?: boolean;
    /** Whether the column can be sorted. */
    sortable?: boolean;
    /** Default sort order index (lower values are sorted first). Negative or undefined means no default sort. */
    sortOrder?: number;
    /** Whether the column participates in tab-stop navigation. */
    tabbable?: boolean;
    /** Order index for grouping; controls group-by precedence when multiple columns are grouped. */
    groupOrder?: number;
    /** Aggregation used for group / footer summaries. See {@link SummaryType}. */
    summaryType?: SummaryType;
    /** When true the cell value is rendered as a link that opens the record's edit dialog. */
    editLink?: boolean;
    /** Row type key used for the edit link dialog (defaults to the current row type). */
    editLinkItemType?: string;
    /** Field name that provides the ID for the edit link (defaults to the identity field). */
    editLinkIdField?: string;
    /** Extra CSS class for the edit link anchor. */
    editLinkCssClass?: string;
    /**
     * Whether the edit link is a quiet one, which looks like the text of its cell until the row is hovered or
     * the link has the focus (`true`), a full link (`false`), or as the grid decides (not set), see
     * `DataGrid.getEditLinks`.
     */
    editLinkQuiet?: boolean;
    /**
     * The record views of the property, client side components that show something about the record of the property,
     * e.g. a hover card of the customer of an order on its customer name, from the `RecordViewTypeAttribute`s of the
     * property. The host of the property, e.g. a grid, shows the ones whose placement it supports.
     */
    recordViews?: RecordViewInfo[];
    /** Filter editor type key that determines the filtering UI for this field (e.g. `"String"`, `"Date"`). */
    filteringType?: string;
    /** Options passed to the filtering editor. */
    filteringParams?: any;
    /** Field that provides the ID value for filtering (useful for lookup display fields). */
    filteringIdField?: string;
    /** When true the column cannot be used as a filter criterion. */
    notFilterable?: boolean;
    /** When true the field appears only in filter dialogs / panels and not in the grid itself. */
    filterOnly?: boolean;
    /** Whether the field appears in the quick-filter bar above the grid. */
    quickFilter?: boolean;
    /** Options for the quick-filter editor. */
    quickFilterParams?: any;
    /** When true a separator is rendered before this quick filter in the bar. */
    quickFilterSeparator?: boolean;
    /** Extra CSS class for the quick-filter item. */
    quickFilterCssClass?: string;
    /** When true the quick filter stays visible while the bar is collapsed, e.g. on a phone. */
    quickFilterPinned?: boolean;
}

/**
 * Alias for {@link PropertyItem}.
 * Prefer {@link UIFieldItem} for new code; `PropertyItem` is kept for compatibility and may be phased out.
 */
export type UIFieldItem = PropertyItem;

/**
 * Metadata bundle for a form or columns set.
 * @property items - Primary fields / columns in display order.
 * @property additionalItems - Extra fields not shown by default but available via column picker or customization (e.g. audit fields).
 */
export interface PropertyItemsData {
    /** Primary fields / columns in display order. */
    items: PropertyItem[];
    /** Extra fields available on demand (e.g. via column picker); not rendered initially. */
    additionalItems: PropertyItem[];
    /** Optional revision number for the property items (0 or undefined means no revision). */
    revision?: number;
    /**
     * The record views of the columns class as a whole, e.g. a card view that is an alternate view of the rows of the
     * grid, from the `RecordViewTypeAttribute`s on the class. The ones of a property are on its item, see
     * {@link PropertyItem.recordViews}.
     */
    recordViews?: RecordViewInfo[];
    /**
     * Where the labels of the fields of the form are, from the `LabelPlacementAttribute` on the form class: "side",
     * beside the editors, or "top", over them. Without it, `PropertyGrid.defaultOptions.labelPlacement` applies.
     */
    labelPlacement?: "side" | "top";
}

/**
 * Alias for {@link PropertyItemsData}.
 * Prefer {@link UIFieldSet} for new code; `PropertyItemsData` is kept for compatibility.
 */
export type UIFieldSet = PropertyItemsData;