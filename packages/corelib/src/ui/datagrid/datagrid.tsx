import { bindThis } from "@serenity-is/domwise";
import { AutoTooltips, Column, ColumnSort, EditorLock, FormatterContext, SleekGrid, type CellKeyboardEvent, type CellMouseEvent, type GridOptions, type GridSortEvent, type ISleekGrid } from "@serenity-is/sleekgrid";
import { Authorization, Criteria, DataGridTexts, Fluent, getWindowLocation, ListResponse, RenderableContent, cssEscape, debounce, getInstanceType, getTypeFullName, getjQuery, nsSerenity, tryGetText, type PropertyItem, type PropertyItemsData, type RecordViewInfo, nowOrThen } from "../../base";
import { PubSub } from "../../base/pubsub";
import { LayoutTimer, canLoadScriptData, getColumnsData, getColumnsDataAsync } from "../../compat";
import { IReadOnly } from "../../interfaces";
import { Format, IRemoteView, PagerOptions, RemoteView, RemoteViewOptions } from "../../slick";
import { AdvancedFilteringAttribute } from "../../types/attributes";
import { DateEditor } from "../editors/dateeditor";
import { SelectEditor } from "../editors/selecteditor";
import { FilterDisplayBar } from "../filtering/filterdisplaybar";
import { FilterStore } from "../filtering/filterstore";
import { EditLink, skipEditLinkFormatPurposes } from "../helpers/editlink";
import { GridRowSelectionMixin } from "../helpers/gridrowselectionmixin";
import { GridUtils } from "../helpers/gridutils";
import { LazyLoadHelper } from "../helpers/lazyloadhelper";
import { PropertyItemColumnConverter } from "../helpers/propertyitemcolumnconverter";
import type { RecordNavigationSource, RecordPosition } from "../helpers/recordnavigationsource";
import { SlickFormatting } from "../helpers/slickformatting";
import { SlickHelper } from "../helpers/slickhelper";
import { ToolButton, CommonActionKeys, Toolbar } from "../widgets/toolbar";
import type { DataGridOptions } from "./datagridoptions";
import { Widget, WidgetProps } from "../widgets/widget";
import { getWidgetFrom, tryGetWidget } from "../widgets/widgetutils";
import type { AutoRegisterArgs } from "./datagrid-autoregisterargs";
import { dataGridDefaults } from "./datagrid-defaults";
import { getDefaultSortBy, getItemCssClass, propertyItemToQuickFilter, sleekGridOnSort } from "./datagrid-internal";
import { GridPersistenceFlags, PersistedGridSettings, SettingStorage, getCurrentSettings, restoreSettingsFrom, type DataGridPersistenceEvent } from "./datagrid-persistence";
import { GridStyle } from "./gridstyle";
import { IDataGrid } from "./idatagrid";
import { IRowDefinition } from "./irowdefinition";
import { QuickFilter } from "./quickfilter";
import { QuickFilterBar } from "./quickfilterbar";
import { QuickSearchField, QuickSearchInput } from "./quicksearchinput";
import { SlickPager } from "./slickpager";
import { Attributes } from "../../types/attributes";

export type { AutoRegisterArgs, AutoRegisterHandler } from "./datagrid-autoregisterargs";
export { omitAllGridPersistenceFlags } from "./datagrid-persistence";
export type { DataGridPersistenceEvent, GridPersistenceFlags, PersistedGridColumn, PersistedGridSettings, SettingStorage } from "./datagrid-persistence";

/** The classes of the grid's element that set the variables a grid style turns off, by the member that turns each one off. */
const gridStyleClasses: [GridStyle, string][] = [
    [GridStyle.NoStripes, "slick-no-odd-even"],
    [GridStyle.NoCellBorders, "slick-no-cell-border"],
    [GridStyle.NoHeaderChrome, "slick-no-header-chrome"]
];

/** Marks a column whose edit link goes to the record of its row, see `DataGrid.getEditLinks`. */
const ownRecordEditLink = Symbol("ownRecordEditLink");
/** The `editLinkQuiet` of the property item of a column, when it is set, see `DataGrid.getEditLinks`. */
const quietEditLink = Symbol("quietEditLink");

/**
 * Base data grid widget that renders tabular data using SleekGrid, with
 * support for columns, sorting, filtering, quick filters, paging, persistence,
 * and toolbar integration.
 * @typeParam TItem - Row type displayed in the grid.
 * @typeParam P - Widget props type.
 */
export class DataGrid<TItem, P = DataGridOptions> extends Widget<P> implements IDataGrid, IReadOnly, RecordNavigationSource {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [IReadOnly, Attributes.deferInit("optional")]);

    declare private _grid: ISleekGrid<TItem>;
    declare private _initialSettings: PersistedGridSettings;
    declare private _layoutTimer: number;
    declare private _populateTimer: number;
    declare private _gridStyleApplied: number;
    /** Whether the layout turned on the auto height of the grid, for a narrow screen, see {@link layout}. */
    declare private _layoutAutoHeight: boolean;
    private persistingColumnResize = false;
    private automaticFlags: GridPersistenceFlags | null = null;
    /** Whether the list was asked for, or is after the grid is shown, see initialPopulate. */
    declare private populatedInitially: boolean;
    /** Whether the filters are asked without the collapsed rows of a tree, see matchesFilters. */
    declare private ignoringCollapsed: boolean;
    /** Whether the saved settings couldn't be read, when they are not replaced by the ones of this grid. */
    declare private settingsUnreadable: boolean;

    /** The title element. */
    declare protected titleDiv: Fluent;
    /** The subtitle under the title, see {@link setSubtitle}. */
    declare private _subtitle: RenderableContent;
    /** The toolbar widget. */
    declare protected toolbar: Toolbar;
    /** The advanced filter bar widget. */
    declare protected filterBar: FilterDisplayBar;
    /** The quick filters container element. */
    declare protected quickFiltersDiv: Fluent;
    /** The quick filter bar widget. */
    declare protected quickFiltersBar: QuickFilterBar;
    /** The container element that hosts the grid. */
    declare protected slickContainer: Fluent;
    /** The property items data for this grid. */
    declare protected propertyItemsData: PropertyItemsData;
    /** Counter tracking nested settings restoration. */
    declare protected restoringSettings: number;
    /** The remote view used for paging and server communication. */
    declare public view: IRemoteView<TItem>;

    /** Whether dialogs opened from this grid should be shown as panels. */
    declare public openDialogsAsPanel: boolean;

    /**
     * Settings for all data grids, which an application sets in its script initialization. They are not merged into
     * the options of a grid: each grid reads them when it needs them. Where a setting names an option or a method,
     * e.g. the `hideRefreshWithPager` option, a grid changes it for itself with that.
     */
    public static readonly defaultOptions = dataGridDefaults;

    /** Default row height used when creating grids. */
    static get defaultRowHeight() { return dataGridDefaults.rowHeight; }
    /**
     * Default storage used for grid persistence.
     * @returns The current persistence storage.
     */
    static get defaultPersistenceStorage() { return dataGridDefaults.persistenceStorage; }
    /**
     * Sets the default storage used for grid persistence.
     * @param value - Persistence storage to use (e.g. `localStorage`-backed).
     */
    static set defaultPersistenceStorage(value: SettingStorage) { dataGridDefaults.persistenceStorage = value; }
    /**
     * Default column width scale applied to all grids.
     * @returns The current column width scale.
     */
    static get defaultColumnWidthScale() { return dataGridDefaults.columnWidthScale; }
    /**
     * Sets the default column width scale applied to all grids.
     * @param value - Scale factor (e.g. `1.1` for 10% wider).
     */
    static set defaultColumnWidthScale(value: number) { dataGridDefaults.columnWidthScale = value; }
    /**
     * Default column width delta applied to all grids.
     * @returns The current column width delta.
     */
    static get defaultColumnWidthDelta() { return dataGridDefaults.columnWidthDelta; }
    /**
     * Sets the default column width delta applied to all grids.
     * @param value - Delta in pixels added to each column width.
     */
    static set defaultColumnWidthDelta(value: number) { dataGridDefaults.columnWidthDelta = value; }

    /** Static event raised after any grid is initialized. */
    public static readonly onAfterInit = new PubSub<DataGridInitEvent>();
    /** Raised after this grid is initialized. */
    public readonly onAfterInit = new PubSub<DataGridInitEvent>();
    /** Raised to determine whether the grid can submit its view. */
    public readonly onCanSubmit = new PubSub<DataGridSubmitEvent>();
    /** Raised when the grid data changes. */
    public readonly onDataChanged = new PubSub<DataGridChangeEvent>();
    /** Raised while filtering items in the view. */
    public readonly onFiltering = new PubSub<DataGridFilteringEvent<TItem>>();
    /** Raised before/after persisting or restoring grid settings. */
    public readonly onPersistence = new PubSub<DataGridPersistenceEvent>();
    /** Raised when the view processes a list response. */
    public readonly onProcessData = new PubSub<DataGridProcessEvent<TItem>>();
    /** Raised to determine whether the view submit should proceed. */
    public readonly onSubmitting = new PubSub<DataGridSubmitEvent>();
    /** Raised after view parameters are prepared for submission. */
    public readonly onSetViewParams = new PubSub<DataGridEvent>();

    /**
     * Creates a data grid widget.
     * @param props - Widget props forwarded to the base widget.
     */
    constructor(props: WidgetProps<P>) {
        super(props);

        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a grid that defers its initialization (see {@link Widget.isDeferredInit}): what the constructor does for the
     * others, and then its columns, with the property items it loads asynchronously. The part before the property
     * items runs at once, e.g. the toolbar and the view.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => this.domNode ? this.#sharedInit() : undefined);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a grid that defers it: the grid, and
     * then its columns, with the property items. A grid that defers its initialization loads the property items
     * asynchronously and waits for them. It is private, so that a subclass can't override it, which would run in the
     * constructor of this class, before the subclass's own fields are initialized.
     */
    #sharedInit(): void | Promise<void> {
        this.initDataGrid();
        // the grid may be destroyed while its property items load, e.g. as its page shows another record
        if (this.usesDeferredInit)
            return this.getPropertyItemsDataAsync().then(itemsData => this.domNode ? this.propertyItemsReady(itemsData) : undefined);

        this.syncOrAsyncThen(this.getPropertyItemsData, this.getPropertyItemsDataAsync, itemsData => {
            if (!this.domNode)
                return;
            this.propertyItemsReady(itemsData);
        });
    }

    /**
     * What the grid does before its property items are loaded: its style, layout, title, toolbar, container and view.
     */
    private initDataGrid() {
        this.restoringSettings = 0;
        this.domNode.classList.add('s-DataGrid');
        this.setGridStyle(this.getInitialGridStyle());

        const layout = bindThis(this).layoutTimerCallback;
        this.element.addClass('require-layout').on('layout.' + this.uniqueName, layout);

        if (this.useLayoutTimer())
            this._layoutTimer = LayoutTimer.onSizeChange(() => this.domNode && this.domNode, debounce(layout, 50), { debounceTimes: 1 });

        this.setTitle(this.getInitialTitle());

        const buttons = this.getButtons();
        if (buttons != null) {
            this.createToolbar(buttons);
        }

        this.slickContainer = this.createSlickContainer();
        this.view = this.createView();
    }

    /**
     * Hook invoked when the grid is registered as an auto-registering plugin.
     * @param args - Auto-registration arguments.
     */
    protected autoRegisteringPlugin(args: AutoRegisterArgs): void {
    }

    private layoutTimerCallback() {
        this.layout();
        if (this._layoutTimer != null)
            LayoutTimer.store(this._layoutTimer);
    }

    /**
     * Called once property items are available; creates the grid, filter bar,
     * pager, quick filters, and restores persisted settings.
     * @param itemsData - Property items and additional items for the grid.
     */
    protected propertyItemsReady(itemsData: PropertyItemsData): void | PromiseLike<void> {
        this.propertyItemsData = itemsData;
        const sleekGrid = (this as any).createSlickGrid();
        this._grid ??= sleekGrid;
        this.initSleekGrid();
        this.initRowSelector();

        if (this.enableAdvancedFiltering()) {
            this.createFilterBar();
        }

        if (this.usePager()) {
            this.createPager();
            // the refresh button is hidden for a grid with a pager, see hideRefreshWithPager, which was before the
            // pager was created; it is shown again if the pager turned out to have no reload button
            if (this.toolbar?.isActionHidden(CommonActionKeys.Refresh, "pager") &&
                !this.domNode.querySelector(":scope > .slick-pg .slick-pg-reload"))
                this.toolbar.setActionHidden(CommonActionKeys.Refresh, false, "pager");
        }
        this.bindToSlickEvents();
        this.bindToViewEvents();

        if (this.toolbar) {
            this.createToolbarExtensions();
        }

        this.createQuickFilters();

        this.updateInterface();

        // call before restoring settings so global handlers can add mixins/plugins before that
        DataGrid.onAfterInit.notify({ dataGrid: this });
        this.onAfterInit.notify({ dataGrid: this });
        const afterInit = this.afterInit();

        const restore = () => {
            // a grid that defers its initialization may be destroyed while it waits
            if (!this.domNode)
                return;

            this.initialSettings = this.getCurrentSettings({ columnWidths: true });

            const restoreResult = this.restoreSettings(null, null);
            if ((restoreResult as any)?.then)
                return (restoreResult as Promise<void>).then(() => { window.setTimeout(() => this.initialPopulate(), 0); });
            else
                window.setTimeout(() => this.initialPopulate(), 0);
        };

        // a grid that defers its initialization waits for an async afterInit, for its quick filter editors that load, e.g.
        // their lookups, so that the restored values find their items, and for the restore of its settings, so that it is
        // initialized when they are done; the others go on as they did
        if (this.usesDeferredInit)
            return Promise.resolve(afterInit).then(() => this.quickFiltersBar?.getEditorsLoading()).then(restore);

        restore();
    }

    /**
     * Returns the record views that the columns class of the grid has as a whole, e.g. a card view that is an
     * alternate view of its rows, from the `RecordViewTypeAttribute`s on the class, which the mixins of the grid read to
     * create the views, e.g. `CardViewMixin` of Serenity.Pro.Extensions. The ones of a property are on its column.
     * @returns The record views, an empty list when there are none.
     */
    public getRecordViews(): RecordViewInfo[] {
        return this.propertyItemsData?.recordViews ?? [];
    }

    /**
     * The mixin of the check boxes that select the rows of the grid, if it has one, e.g. when a page created
     * it, or when a columns class declares the column with a `RowSelectionColumn` attribute and
     * {@link ensureRowSelection} created it. It is not stored by the grid, as the mixin keeps itself in a
     * registry, which {@link GridRowSelectionMixin.tryGetInstance} reads. It is named `rowSelector`, and not
     * `rowSelection`, so that it does not clash with the field of the same name that the pages keep.
     */
    protected get rowSelector(): GridRowSelectionMixin {
        return GridRowSelectionMixin.tryGetInstance(this);
    }

    /**
     * Creates the row selection mixin of the grid when its columns have the column of the check boxes that
     * select the rows, which a columns class gets with a `RowSelectionColumn` attribute of the server, so
     * that a page does not have to create the mixin, nor add the column itself. The mixin keeps itself in a
     * registry of its own, so a page that created one already keeps it, and the grid does not hold it.
     */
    protected initRowSelector(): void {
        if (!this._grid ||
            GridRowSelectionMixin.tryGetInstance(this) ||
            !this._grid.getColumns()?.some(GridRowSelectionMixin.isSelectColumn))
            return;

        new GridRowSelectionMixin(this);
    }

    /**
     * Called once the columns, toolbar and quick filters of the grid are ready, before its settings are restored. In a
     * grid that initializes in its constructor, this is during the constructor of DataGrid, before the subclasses'
     * constructors and field initializers run. A grid that defers its initialization (see Widget.isDeferredInit) does
     * this work after `await super.deferredInit()` instead.
     */
    protected afterInit() {
    }

    /**
     * Whether the grid should load property items asynchronously.
     * @returns True when async loading is used; false by default.
     * @deprecated Defer the initialization instead, see {@link Widget.isDeferredInit}, which loads them asynchronously and waits for
     * them.
     */
    protected useAsync(): boolean {
        return false;
    }

    /**
     * What the grid hides of the look its theme gives to grids, so it looks more like a plain table, which is nothing
     * by default, so the grid looks as the theme says. It is called while the grid is being created, so it can only
     * use the options and static values.
     * @returns The members of {@link GridStyle} to apply, combined, or null.
     */
    protected getInitialGridStyle(): GridStyle | null {
        return null;
    }

    /**
     * Sets what the grid hides of the look its theme gives to grids, which a grid does at its creation from
     * {@link getInitialGridStyle}. It adds or removes the `slick-no-odd-even`, `slick-no-cell-border` and `slick-no-header-chrome`
     * classes of the grid's element, which set the `--s-stripes`, `--s-cell-borders` and `--s-header-chrome` variables
     * to 0, so the theme decides for the others.
     * @param style The members of {@link GridStyle} to apply, combined, or null for the look of the theme. A number
     * given as text, as an enum editor stores it, is accepted.
     */
    public setGridStyle(style: GridStyle | null | undefined): void {
        const flags = Number(style) || 0;
        // only the classes this method added are removed, as the element may have the same classes from its props or markup
        const applied = this._gridStyleApplied ?? 0;
        for (const [flag, cssClass] of gridStyleClasses) {
            const on = (flags & flag) === flag;
            if (on)
                this.domNode.classList.add(cssClass);
            else if ((applied & flag) === flag)
                this.domNode.classList.remove(cssClass);
        }
        this._gridStyleApplied = flags;
    }

    /**
     * Whether the grid should use the layout timer for responsive resizing.
     * @returns True when the layout timer is used.
     */
    protected useLayoutTimer() {
        return true;
    }

    /**
     * Whether the grid is as high as its rows on a narrow screen, so the page scrolls instead of the grid, which a grid
     * with the `responsive-height` class is, e.g. of a full height grid page. See {@link layout}.
     * @returns True for the auto height on a narrow screen.
     */
    protected useNarrowAutoHeight(): boolean {
        return this.domNode.classList.contains('responsive-height');
    }

    /**
     * Recalculates the grid layout, handling responsive height behavior. On a screen narrower than 768 pixels, a grid
     * that {@link useNarrowAutoHeight} says so is as high as its rows, unless its view can't be, i.e. one that has a row
     * for each row of the server and loads the ones in the viewport, which says so with a `supportsAutoHeight` property
     * that is false, as all its rows would be in view and loaded. Such a grid gets the `s-narrow-fixed-height` class
     * instead, which gives it a height of its own, so it scrolls.
     */
    protected layout(): void {
        if (!this.domNode || !Fluent.isVisibleLike(this.domNode) || !this.slickContainer || !this._grid)
            return;

        const narrowAutoHeight = this.useNarrowAutoHeight() && window.innerWidth < 768;
        const viewSupportsAutoHeight = (this.view as any)?.supportsAutoHeight !== false;
        this.domNode.classList.toggle('s-narrow-fixed-height', narrowAutoHeight && !viewSupportsAutoHeight);
        const autoHeight = this._grid.getOptions().autoHeight;
        const shouldAutoHeight = narrowAutoHeight && viewSupportsAutoHeight;

        if (shouldAutoHeight) {
            if (!autoHeight) {
                this._grid.setOptions({ autoHeight: true });
                this._layoutAutoHeight = true;
            }
        }
        // only an auto height that the layout turned on is turned off, as the options of a grid may ask for it
        else if (autoHeight && this._layoutAutoHeight) {
            this._layoutAutoHeight = false;
            this.slickContainer.getNode().style.height = "";
            this.slickContainer.findAll('.slick-viewport').forEach(x => x.style.height = "");
            this._grid.setOptions({ autoHeight: false });
        }

        this._grid.resizeCanvas();
    }

    /**
     * Returns the initial title shown above the grid.
     * @returns The title text, or null for no title.
     */
    protected getInitialTitle(): RenderableContent {
        return null;
    }

    /**
     * Hook for subclasses to add extra toolbar buttons or controls.
     */
    protected createToolbarExtensions(): void {
    }

    /**
     * Ensures the quick filter bar exists and returns it.
     * @returns The quick filter bar instance.
     */
    protected ensureQuickFilterBar(): QuickFilterBar {

        if (this.quickFiltersDiv == null)
            this.createQuickFilters([]);

        return this.quickFiltersBar;
    }

    /**
     * Creates the quick filter bar with the given filters.
     * @param filters - Quick filter definitions to render.
     */
    protected createQuickFilters(filters?: QuickFilter<Widget<any>, any>[]): void {

        if (this.quickFiltersDiv == null && (filters != null ||
            ((filters = this.getQuickFilters()) && filters != null && filters.length))) {
            this.quickFiltersDiv = Fluent(<div class="quick-filters-bar" />);
            if (this.toolbar) {
                this.toolbar.domNode.append(<div class="clear" />, this.quickFiltersDiv.getNode());
            }
            else {
                this.quickFiltersDiv.appendTo(Fluent(<div class="s-Toolbar" />).insertBefore(this.slickContainer));
            }

            this.quickFiltersBar = new QuickFilterBar({
                filters: filters,
                getTitle: (filter: QuickFilter<Widget<any>, any>) => this.determineText(pre => pre + filter.field),
                idPrefix: this.uniqueName + '_QuickFilter_',
                element: this.quickFiltersDiv,
                // the editors of a grid that defers its initialization may defer theirs too, e.g. load their lookups
                deferInit: this.usesDeferredInit
            });
            this.quickFiltersBar.onChange = (e) => this.quickFilterChange(e);
        }
    }

    /**
     * Returns the quick filter definitions derived from the grid columns.
     * @returns Quick filter definitions for columns marked as quick filters.
     */
    protected getQuickFilters(): QuickFilter<Widget<any>, any>[] {
        return this.allColumns.filter(function (x) {
            return x.sourceItem &&
                x.sourceItem.quickFilter === true &&
                (x.sourceItem.readPermission == null ||
                    Authorization.hasPermission(x.sourceItem.readPermission));
        }).map(x => DataGrid.propertyItemToQuickFilter(x.sourceItem))
            .filter(x => x != null);
    }

    /**
     * Converts a property item to a quick filter definition.
     * @param item - Property item to convert.
     * @returns The quick filter definition, or null if not applicable.
     */
    public static propertyItemToQuickFilter(item: PropertyItem): QuickFilter<any, any> | null {
        return propertyItemToQuickFilter(item);
    }

    /**
     * Finds a quick filter widget by field name.
     * @param type - Widget constructor type.
     * @param field - Field name of the quick filter.
     * @returns The widget instance.
     */
    protected findQuickFilter<TWidget>(type: { new(...args: any[]): TWidget }, field: string): TWidget {
        if (this.quickFiltersBar != null)
            return this.quickFiltersBar.find(type, field);

        const selector = '#' + cssEscape(this.uniqueName + '_QuickFilter_' + field);
        return getWidgetFrom(this.domNode?.querySelector(selector) ?? selector, type);
    }

    /**
     * Tries to find a quick filter widget by field name.
     * @param type - Widget constructor type.
     * @param field - Field name of the quick filter.
     * @returns The widget instance, or null if not found.
     */
    protected tryFindQuickFilter<TWidget>(type: { new(...args: any[]): TWidget }, field: string): TWidget {
        if (this.quickFiltersBar != null)
            return this.quickFiltersBar.tryFind(type, field);

        const selector = '#' + cssEscape(this.uniqueName + '_QuickFilter_' + field);
        return tryGetWidget(this.domNode?.querySelector(selector) ?? selector, type);
    }

    /**
     * Creates the include-deleted toggle button when the row type supports it.
     */
    protected createIncludeDeletedButton(): void {
        if (this.getIsActiveProperty() || this.getIsDeletedProperty()) {
            this.toolbar.createButton(this.toolbar.domNode.querySelector(":scope > .tool-group:last-of-type") ?? this.toolbar.domNode,
                GridUtils.includeDeletedToggleButton(this.view));
        }
    }

    /**
     * Returns the include-deleted toggle: the button of the toolbar, wherever it is placed, or the toggle
     * `GridUtils.addIncludeDeletedToggle` adds, for a grid that still creates that one.
     */
    protected getIncludeDeletedToggle(): HTMLElement {
        return this.toolbar?.findButton("s-IncludeDeletedToggle").getNode() ??
            this.domNode.querySelector<HTMLElement>('.s-IncludeDeletedToggle');
    }

    /**
     * Returns the quick search fields available for this grid.
     * @returns The quick search fields, or null for none.
     */
    protected getQuickSearchFields(): QuickSearchField[] {
        return null;
    }

    /**
     * Creates the quick search input in the toolbar.
     */
    protected createQuickSearchInput(): void {
        const input = GridUtils.addQuickSearch({
            container: this.toolbar.domNode, 
            view: this.view, 
            fields: this.getQuickSearchFields(), 
            beforeSearch: () => this.persistSettings(null)
        });
        input?.domNode?.setAttribute('id', this.idPrefix + 'QuickSearchInput');
    }

    /**
     * Cleans up event subscriptions, widgets, and the underlying grid.
     */
    public override destroy() {
        this.onAfterInit?.clear();
        this.onDataChanged?.clear();
        this.onPersistence?.clear();

        if (this._layoutTimer) {
            this._layoutTimer = LayoutTimer.off(this._layoutTimer);
        }
        if (this._populateTimer != null) {
            LayoutTimer.off(this._populateTimer);
            this._populateTimer = null;
        }
        if (this.quickFiltersBar) {
            this.quickFiltersBar.destroy();
            this.quickFiltersBar = null;
        }

        if (this.toolbar) {
            // it may be waiting for a pause in typing to search
            const search = this.toolbar.domNode?.querySelector<HTMLElement>(".s-QuickSearchInput");
            search && tryGetWidget(search, QuickSearchInput)?.destroy();
            this.toolbar.destroy();
            this.toolbar = null;
        }

        // the mixin belongs to the grid, so it goes with it, whether a page created it or the grid did
        GridRowSelectionMixin.tryGetInstance(this)?.destroy();

        if (this._grid) {
            this._grid.onClick.unsubscribe(this.handleGridClick);
            this._grid.onKeyDown?.unsubscribe(this.handleGridKeyDown);
            this._grid.onSort.unsubscribe(this.handleGridSort);
            this._grid.onColumnsResized.unsubscribe(this.handleGridColumnsResized);
            this._grid.onColumnsReordered.unsubscribe(this.handleGridColumnsReordered);
            this._grid.destroy();
            this._grid = null;
        }

        if (this.view) {
            this.view.onDataChanged.unsubscribe(this.viewDataChanged);
            this.view.onSubmit = null;
            this.view.setFilter(null);
            // the rows the view asked for may still arrive, e.g. when a widget of a dashboard is designed while it loads,
            // and they would reach the grid and the cells that are destroyed
            this.view.destroy?.();
            this.view = null;
        }

        // a title placed outside the grid, e.g. in the header of its page, does not go with the element of the grid
        this.titleDiv?.remove();
        this.titleDiv = null;
        super.destroy();
    }

    /**
     * Returns the CSS class for a grid row based on its active/deleted state.
     * @param item - The row item.
     * @param index - The row index.
     * @returns The CSS class name, or an empty string.
     */
    protected getItemCssClass(item: TItem, index: number): string {
        return getItemCssClass(item, this.getIsActiveProperty(), this.getIsDeletedProperty());
    }

    /**
     * Returns row metadata (e.g. CSS classes) for the given item.
     * @param item - The row item.
     * @param index - The row index.
     * @returns Row metadata object.
     */
    protected getItemMetadata(item: TItem, index: number): any {
        const itemClass = this.getItemCssClass(item, index);
        if (!itemClass) {
            return new Object();
        }
        return { cssClasses: itemClass };
    }

    /**
     * Applies defaults and width adjustments to the given columns.
     * @param columns - Columns to post-process.
     * @returns The processed columns.
     */
    protected postProcessColumns(columns: Column[]): Column[] {
        SlickHelper.setDefaults(columns, this.getLocalTextDbPrefix());

        const delta = this.getColumnWidthDelta();
        let scale = this.getColumnWidthScale();
        if (scale < 0)
            scale = 1;
        if (delta !== 0 || scale !== 1) {
            for (const col of columns) {
                if (typeof col.width === "number")
                    col.width = Math.round(col.width * scale + delta);
                if (typeof col.explicitWidth === "number")
                    col.explicitWidth = Math.round(col.explicitWidth * scale + delta);
                if (typeof col.minWidth === "number")
                    col.minWidth = Math.round(col.minWidth * scale + delta);
                if (typeof col.maxWidth === "number")
                    col.maxWidth = Math.round(col.maxWidth * scale + delta);
            }
        }

        // the grid keeps the widths between these, and the explicit width is compared with the width
        for (const col of columns) {
            if (typeof col.explicitWidth === "number")
                col.explicitWidth = Math.max(col.minWidth || 0, Math.min(col.maxWidth || Infinity, col.explicitWidth));
        }

        return columns;
    }

    /**
     * Returns the width delta applied to all columns.
     * @returns The column width delta.
     */
    protected getColumnWidthDelta() {
        return DataGrid.defaultColumnWidthDelta ?? 0;
    }

    /**
     * Returns the width scale applied to all columns.
     * @returns The column width scale.
     */
    protected getColumnWidthScale() {
        return DataGrid.defaultColumnWidthScale ?? 1;
    }

    /**
     * Performs the initial data population, optionally waiting until visible.
     */
    protected initialPopulate(): void {
        this.populatedInitially = true;
        const self = this;
        if (this.populateWhenVisible()) {
            this._populateTimer != null && LayoutTimer.off(this._populateTimer);
            this._populateTimer = LazyLoadHelper.executeEverytimeWhenShown(this.domNode, function () {
                self.refreshIfNeeded();
            }, false);
            if (Fluent.isVisibleLike(this.domNode) && this.view) {
                this.view.populate();
            }
            else {
                // it loads once it is shown
                this.slickContainer?.data("needsRefresh", "true");
            }
        }
        else if (this.view) {
            this.view.populate();
        }
    }

    /**
     * Whether the given column can be used in the advanced filter bar.
     * @param column - Column to check.
     * @returns True when the column is filterable.
     */
    protected canFilterColumn(column: Column): boolean {
        return (column.sourceItem != null &&
            column.sourceItem.notFilterable !== true &&
            (column.sourceItem.readPermission == null ||
                Authorization.hasPermission(column.sourceItem.readPermission)));
    }

    /**
     * Initializes the filter bar store with the filterable columns.
     */
    protected initializeFilterBar() {

        this.filterBar.set_store(new FilterStore(
            this.allColumns
                .filter(c => this.canFilterColumn(c))
                .map(x => x.sourceItem)));

        this.filterBar.get_store().add_changed(bindThis(this).filterStoreChanged);
    }

    /**
     * Handles filter store changes by persisting settings and refreshing.
     */
    protected filterStoreChanged() {
        if (this.restoringSettings <= 0) {
            this.persistSettings();
            this.view && (this.view.seekToPage = 1);
            this.refresh();
        }
    }

    /**
     * Creates initial column set for this grid. This column set is then passed
     * to postProcessColumns to adjust widths etc, and then used as the initial
     * columns for the slickgrid.
     */
    protected createColumns(): Column<TItem>[] {
        const items = this.getPropertyItems();
        return this.propertyItemsToColumns(items);
    }

    /**
     * Creates the SleekGrid columns. This method calls createColumns (via getColumns for compatibility) and then post processes them.
     * @returns The SleekGrid columns.
     */
    protected createSleekColumns(): Column<TItem>[] {
        const columns = (this as any).getColumns();
        return this.postProcessColumns(columns || []) || [];
    }

    /**
     * Creates the underlying SleekGrid instance with the processed columns.
     * @returns The created grid instance.
     */
    protected createSlickGrid(): ISleekGrid<TItem> | null {
        const columns = this.createSleekColumns();
        const slickOptions = this.getSlickOptions();
        this._grid = new SleekGrid(this.slickContainer.getNode(), this.view as any, columns, slickOptions);
        this._grid.registerPlugin(new AutoTooltips({ enableForHeaderCells: true }));
        this.setInitialSortOrder();
        return this._grid;
    }

    /**
     * Hook for subclasses to initialize the grid after creation.
     */
    protected initSleekGrid(): void {
    }

    /**
     * Applies the default sort order to the grid and view.
     */
    protected setInitialSortOrder(): void {
        const sortBy = this.getDefaultSortBy();

        if (this.view) {
            this.view.sortBy = Array.prototype.slice.call(sortBy);
        }

        const columns = this._grid.getColumns();
        const columnOf = (field: string) => (columns.find(x => x.id === field) ?? columns.find(x => x.field === field))?.id ?? field;
        const mapped = sortBy.map(function (s): ColumnSort {
            if (s && s.toLowerCase().endsWith(' desc')) {
                return {
                    columnId: columnOf(s.substr(0, s.length - 5).trimEnd()),
                    sortAsc: false
                }
            }
            else return {
                columnId: columnOf(s),
                sortAsc: true
            }
        });

        this._grid.setSortColumns(mapped);
    }

    /**
     * Returns the item at the given row index.
     * @param row - Row index.
     * @returns The item at that row.
     */
    itemAt(row: number): TItem {
        return this._grid.getDataItem(row);
    }

    /**
     * Returns the id of the given item using the grid id property.
     * @param item - The item.
     * @returns The item id.
     */
    itemId(item: TItem): any {
        return (item as any)[this.getIdProperty()];
    }

    /**
     * Returns the number of rows in the grid.
     * @returns The row count.
     */
    rowCount() {
        return this._grid.getDataLength();
    }

    /**
     * Returns the items currently displayed in the grid.
     * @returns The grid items.
     */
    getItems(): TItem[] {
        return this.view.getItems();
    }

    /**
     * Sets the items displayed in the grid.
     * @param value - The items to display.
     */
    setItems(value: TItem[]) {
        this.view.setItems(value, true);
    }

    /**
     * Handles grid sort events by applying the sort and persisting settings.
     * @param e - Grid sort event.
     */
    protected handleGridSort(e: GridSortEvent) {
        sleekGridOnSort(this.view, e.args);
        this.persistSettings();
    }

    /**
     * Handles grid cell click events by delegating to onClick.
     * @param e - Cell mouse event.
     */
    protected handleGridClick(e: CellMouseEvent) {
        this.onClick(e, e.row, e.cell);
    }

    /**
     * Handles grid key down events by delegating to onKeyDown.
     * @param e - Cell keyboard event.
     */
    protected handleGridKeyDown(e: CellKeyboardEvent) {
        this.onKeyDown(e, e.row, e.cell);
    }

    /**
     * Persists settings when columns are reordered.
     */
    protected handleGridColumnsReordered() {
        this.persistSettings();
    }

    /**
     * Persists settings when columns are resized.
     */
    protected handleGridColumnsResized() {
        const previous = this.persistingColumnResize;
        this.persistingColumnResize = true;
        try {
            this.persistSettings();
        }
        finally {
            this.persistingColumnResize = previous;
        }
    }

    /**
     * Subscribes to the underlying grid events.
     */
    protected bindToSlickEvents() {
        const boundThis = bindThis(this);
        this._grid.onSort.subscribe(boundThis.handleGridSort);
        this._grid.onClick.subscribe(boundThis.handleGridClick);
        this._grid.onKeyDown?.subscribe(boundThis.handleGridKeyDown);
        this._grid.onColumnsReordered.subscribe(boundThis.handleGridColumnsReordered);
        this._grid.onColumnsResized.subscribe(boundThis.handleGridColumnsResized);
    }

    /**
     * Returns the caption for the add/new button.
     * @returns The add button caption.
     */
    protected getAddButtonCaption(): string {
        return DataGridTexts.asTry().NewButton ?? 'New';
    }

    /**
     * Returns the toolbar buttons for this grid.
     * @returns Tool button definitions.
     */
    protected getButtons(): ToolButton[] {
        return [];
    }

    /**
     * Returns what the dialogs the grid opens for its records step through with their previous and next record
     * buttons, see `EntityDialog.navigationSource`: the grid itself by default. A grid that returns null has dialogs
     * without these buttons.
     */
    protected getRecordNavigationSource(): RecordNavigationSource | null {
        return this;
    }

    /** The IDs of the records in the rows of the grid, without the rows of the groups and their totals. */
    private getRecordIds(): any[] {
        const ids: any[] = [];
        const view = this.view;
        const idField = this.getIdProperty();
        if (!view || !idField)
            return ids;

        for (let i = 0, n = view.getLength(); i < n; i++) {
            const item = view.getItem(i) as any;
            if (item && !item.__nonDataRow && !item.__group && !item.__groupTotals && item[idField] != null)
                ids.push(item[idField]);
        }
        return ids;
    }

    /** How many records come before the ones of the page the grid shows, and how many there are in all, if known. */
    private getRecordPaging(count: number) {
        const info = this.view.getPagingInfo();
        const perPage = info.actualRowsPerPage || info.rowsPerPage || 0;
        const paged = perPage > 0;
        const offset = paged ? (Math.max(info.page || 1, 1) - 1) * perPage : 0;
        const known = !paged || (info.totalCount != null && !info.indeterminate);
        const total = !paged ? count : known ? Math.max(info.totalCount, offset + count) : null;
        return {
            paged, offset, total, page: Math.max(info.page || 1, 1),
            more: paged && (known ? offset + count < total : !!info.hasMore)
        };
    }

    /** @inheritdoc */
    public getRecordPosition(entityId: any): RecordPosition | null {
        if (!this.view || entityId == null)
            return null;

        const ids = this.getRecordIds();
        const local = ids.findIndex(x => x === entityId || String(x) === String(entityId));
        if (local < 0)
            return null;

        const paging = this.getRecordPaging(ids.length);
        return {
            index: paging.offset + local,
            total: paging.total,
            hasPrevious: local > 0 || paging.offset > 0,
            hasNext: local < ids.length - 1 || paging.more
        };
    }

    /** @inheritdoc */
    public getAdjacentRecordId(entityId: any, direction: -1 | 1, lastIndex?: number): any | PromiseLike<any> {
        if (!this.view || entityId == null)
            return null;

        const ids = this.getRecordIds();
        const paging = this.getRecordPaging(ids.length);
        const local = ids.findIndex(x => x === entityId || String(x) === String(entityId));
        let target: number;
        if (local >= 0)
            target = local + direction;
        else if (lastIndex != null) {
            // it is not in the list any more, and the one after it has taken its place
            const was = Math.min(Math.max(lastIndex - paging.offset, 0), ids.length);
            target = direction > 0 ? was : was - 1;
        }
        else
            return null;

        if (target >= 0 && target < ids.length)
            return ids[target];

        // the record is in the page before or after the one the grid shows, which loads that page
        if (!paging.paged || (target < 0 ? paging.page <= 1 : !paging.more))
            return null;

        const view = this.view;
        const page = paging.page + (target < 0 ? -1 : 1);
        return new Promise<any>(resolve => {
            const done = () => {
                view.onDataLoaded.unsubscribe(done);
                if (!this.view)
                    return resolve(null);
                const shown = view.getPagingInfo().page;
                if (shown !== page) {
                    // it couldn't be loaded, so a refresh stays in the page that is shown
                    view.seekToPage = shown;
                    return resolve(null);
                }
                const loaded = this.getRecordIds();
                resolve(loaded.length ? (direction > 0 ? loaded[0] : loaded[loaded.length - 1]) : null);
            };
            view.onDataLoaded.subscribe(done);
            view.setPagingOptions({ page });
            // nothing is loading when the view could not ask for the page
            !view.getPagingInfo().loading && done();
        });
    }

    /** @inheritdoc */
    public subscribeRecordsChanged(handler: () => void): () => void {
        const view = this.view;
        if (!view)
            return () => { };
        const loaded = () => handler();
        view.onDataLoaded.subscribe(loaded);
        return () => view.onDataLoaded.unsubscribe(loaded);
    }

    /**
     * Opens an edit dialog for the given entity or id.
     * @param entityOrId - Entity instance or identifier to edit.
     */
    protected editItem(entityOrId: any): void {
        throw new Error("Not Implemented!");
    }

    /**
     * Opens an edit dialog for a specific item type.
     * @param itemType - Item type key.
     * @param entityOrId - Entity instance or identifier to edit.
     */
    protected editItemOfType(itemType: string, entityOrId: any): void {
        if (itemType === this.getItemType()) {
            this.editItem(entityOrId);
            return;
        }

        throw new Error("Not Implemented!");
    }

    /**
     * Handles cell clicks, opening edit links when clicked.
     * @param e - Click event.
     * @param row - Row index.
     * @param cell - Cell index.
     */
    protected onClick(e: Event, row: number, cell: number): void {
        if (Fluent.isDefaultPrevented(e)) {
            return;
        }

        let target = e.target as HTMLElement;
        if (!target.classList.contains('s-EditLink')) {
            target = target.closest('a');
        }

        if (target && target.classList.contains('s-EditLink')) {
            e.preventDefault();
            this.editItemOfType(target.dataset.itemType, target.dataset.itemId);
        }
    }

    /**
     * Handles a key pressed in the grid, before the grid itself does. Does nothing by default; a grid that
     * handles a key calls `preventDefault()` and `stopImmediatePropagation()` on the event, so the grid leaves it.
     * @param e - Cell keyboard event, which tells the key and the active cell.
     * @param row - Row index of the active cell, if any.
     * @param cell - Cell index of the active cell, if any.
     */
    protected onKeyDown(e: CellKeyboardEvent, row: number, cell: number): void {
    }

    /**
     * Handles view data changes by notifying subscribers and relaying out.
     */
    protected viewDataChanged(): void {
        this.onDataChanged.notify({ dataGrid: this });
        this.markupReady();
        this.layout();
    }

    /**
     * Subscribes to view events for filtering, submitting, and processing data.
     */
    protected bindToViewEvents(): void {
        const boundThis = bindThis(this);
        this.view.onDataChanged.subscribe(boundThis.viewDataChanged);
        this.view.setFilter(boundThis.handleViewFilter);
        this.view.onSubmit = boundThis.handleViewSubmit;
        this.view.onProcessData = boundThis.handleViewProcessData;
    }

    /**
     * Filters a view item, notifying the onFiltering subscribers.
     * @param item - The item to filter.
     * @returns True when the item matches.
     */
    protected handleViewFilter(item: TItem): boolean { 
        if (!this.onViewFilter(item))
            return false;

        const e: DataGridFilteringEvent<TItem> = { dataGrid: this, item: item, isMatch: true };
        if (this.ignoringCollapsed)
            e.ignoreCollapsed = true;
        this.onFiltering.notify(e, { isCancelled: x => !x.isMatch });
        return e.isMatch;
    }

    /**
     * Whether an item passes the filters of the grid in the browser. A row that is only hidden under a collapsed row,
     * e.g. of a tree, passes, unlike in the rows of the view.
     * @param item - The item to check.
     * @returns True if the item passes.
     */
    public matchesFilters(item: TItem): boolean {
        const previous = this.ignoringCollapsed;
        this.ignoringCollapsed = true;
        try {
            return this.handleViewFilter(item);
        }
        finally {
            this.ignoringCollapsed = previous;
        }
    }

    /**
     * Processes a list response, notifying the onProcessData subscribers.
     * @param response - The list response.
     * @returns The processed response.
     */
    protected handleViewProcessData(response: ListResponse<TItem>): ListResponse<TItem> {
        response = this.onViewProcessData(response);
        const e: DataGridProcessEvent<TItem> = { dataGrid: this, response: response };
        this.onProcessData.notify(e);
        return e.response;
    }

    /**
     * Handles view submission, notifying the onSubmitting subscribers.
     * @returns True when the submit should proceed.
     */
    protected handleViewSubmit(): boolean {
        if (!this.onViewSubmit())
            return false;

        const e: DataGridSubmitEvent = { dataGrid: this, cancel: false };
        this.onSubmitting.notify(e, { isCancelled: x => x.cancel });
        return !e.cancel;
    }

    /**
     * Hook for subclasses to process a list response before it is applied.
     * @param response - The list response.
     * @returns The processed response.
     */
    protected onViewProcessData(response: ListResponse<TItem>): ListResponse<TItem> {
        return response;
    }

    /**
     * Hook for subclasses to filter view items.
     * @param item - The item to filter.
     * @returns True when the item should be included.
     */
    protected onViewFilter(item: TItem): boolean {
        return true;
    }

    /**
     * Collects the fields and referenced fields of all columns into the given map.
     * @param include - Map to populate with column field names.
     */
    protected getIncludeColumns(include: { [key: string]: boolean }): void {
        const columns = this._grid.getColumns();
        for (const column of columns) {
            if (column.field) {
                include[column.field] = true;
            }

            if (column.referencedFields) {
                for (const x of column.referencedFields) {
                    include[x] = true;
                }
            }
        }

        // the rows are grouped by these also when their columns are hidden
        for (const group of this.view?.getGrouping?.() ?? []) {
            if (typeof group?.getter === "string" && group.getter)
                include[group.getter] = true;
        }
    }

    /**
     * Sets the Criteria view parameter from the active filter store criteria.
     */
    protected setCriteriaParameter(): void {
        delete this.view.params['Criteria'];
        if (this.filterBar) {
            const criteria = this.filterBar.get_store().get_activeCriteria();
            if (!Criteria.isEmpty(criteria)) {
                this.view.params.Criteria = criteria;
            }
        }
    }

    /**
     * Sets an equality filter on the view parameters.
     * @param field - Field name.
     * @param value - Equality value.
     */
    protected setEquality(field: string, value: any): void {
        (this.view.params.EqualityFilter ??= {})[field] = value;
    }

    /**
     * Sets the IncludeColumns view parameter from the grid columns.
     */
    protected setIncludeColumnsParameter(): void {
        const include = {};
        this.getIncludeColumns(include);
        const array = [];
        for (const key of Object.keys(include)) {
            array.push(key);
        }
        this.view.params.IncludeColumns = array;
    }

    /**
     * Prepares all view parameters and notifies the onSetViewParams subscribers.
     */
    protected setViewParams(): void {
        this.setCriteriaParameter();
        this.setIncludeColumnsParameter();
        this.invokeSubmitHandlers();
        this.onSetViewParams.notify({ dataGrid: this });
    }

    /**
     * Hook invoked before the view submits; prepares parameters and checks loadability.
     * @returns True when the view can load.
     */
    protected onViewSubmit(): boolean {
        this.setViewParams();

        if (!this.getGridCanLoad())
            return false;

        return true;
    }

    /**
     * Hook invoked when the grid markup is ready after data changes.
     */
    protected markupReady(): void {

    }

    /**
     * Creates the container element that hosts the grid.
     * @returns The grid container element.
     */
    protected createSlickContainer(): Fluent {
        return Fluent(<div class="grid-container" />).appendTo(this.domNode);
    }

    /**
     * Creates the remote view used for paging and server communication.
     * @returns The remote view instance.
     */
    protected createView(): IRemoteView<TItem> {
        const opt = this.getViewOptions();
        // a page of a responsive grid is shorter on a narrow screen, where it is as high as its rows. it is only for the
        // pages of this view, and not for the views of the grids that load their rows as they are scrolled, whose number
        // of rows a request asks for is not a page
        if (opt.rowsPerPage && this.domNode.classList.contains('responsive-height') && window.innerWidth < 768)
            opt.rowsPerPage = 20;
        return new RemoteView<TItem>(opt) as any;
    }

    /**
     * Returns the default sort order for the grid.
     * @returns Array of sort descriptors.
     */
    protected getDefaultSortBy(): any[] {
        return getDefaultSortBy(this._grid);
    }

    /**
     * Whether the grid should render a pager.
     * @returns True when paging is enabled.
     */
    protected usePager(): boolean {
        return false;
    }

    /**
     * Whether advanced filtering is enabled for this grid.
     * @returns True when advanced filtering is enabled.
     */
    protected enableAdvancedFiltering(): boolean {
        return this.getCustomAttribute(AdvancedFilteringAttribute)?.value ??
            (typeof dataGridDefaults.enableAdvancedFiltering === "function" ?
                dataGridDefaults.enableAdvancedFiltering(this)
                : dataGridDefaults.enableAdvancedFiltering) ?? false;
    }

    /**
     * Whether the grid should wait until visible before populating data.
     * @returns True when population waits for visibility.
     */
    protected populateWhenVisible(): boolean {
        return false;
    }

    /**
     * Creates the advanced filter bar and initializes its store.
     */
    protected createFilterBar(): void {
        this.filterBar = new FilterDisplayBar({
            element: el => {
                const after = this.quickFiltersBar?.domNode ?? this.toolbar?.domNode;
                after ? Fluent(el).insertAfter(after) : this.domNode.prepend(el);
            }
        });
        this.initializeFilterBar();
    }

    /**
     * Returns the pager options for this grid.
     * @returns Pager options.
     */
    protected getPagerOptions(): PagerOptions {
        return {
            view: this.view,
            rowsPerPage: 20,
            rowsPerPageOptions: [20, 100, 500, 2500]
        };
    }

    /**
     * Creates the pager widget for this grid.
     */
    protected createPager(): void {
        new SlickPager({ ...this.getPagerOptions(), grid: this.sleekGrid, element: el => this.domNode.append(el) });
    }

    /**
     * Returns the remote view options for this grid.
     * @returns Remote view options.
     */
    protected getViewOptions() {
        const opt: RemoteViewOptions = {};
        opt.idField = this.getIdProperty();
        opt.sortBy = this.getDefaultSortBy();
        opt.serverAggregates = dataGridDefaults.serverAggregates ?? false;
        opt.indentDataRows = dataGridDefaults.indentDataRows;
        opt.displayTotalsRow = dataGridDefaults.displayTotalsRow;

        // see createView for the fewer rows of a page of a responsive grid on a narrow screen
        opt.rowsPerPage = this.usePager() ? 100 : 0;

        opt.getItemMetadata = (item, index) => {
            return this.getItemMetadata(item, index);
        };

        return opt;
    }

    /**
     * Creates the toolbar with the given buttons.
     * @param buttons - Tool button definitions.
     */
    protected createToolbar(buttons: ToolButton[]): void {
        this.toolbar = new Toolbar({
            buttons: buttons,
            hotkeyContext: this.domNode,
            buttonElement: (this.options as DataGridOptions).buttonElement,
            element: el => this.domNode.appendChild(el).classList.add("grid-toolbar")
        }).init();

        if (this.hideRefreshWithPager())
            this.toolbar.setActionHidden(CommonActionKeys.Refresh, true, "pager");
    }

    /**
     * Whether the grid hides the refresh button of its toolbar, as its pager has a reload button that does the same:
     * its `hideRefreshWithPager` option, or `DataGrid.defaultOptions.hideRefreshWithPager`, for a grid that uses a
     * pager. The button is hidden through the toolbar, see `Toolbar.setActionHidden`, with the reason `"pager"`,
     * and shown again once the pager is created, if it has no reload button, e.g. with `showReload: false`.
     */
    protected hideRefreshWithPager(): boolean {
        return ((this.options as DataGridOptions)?.hideRefreshWithPager ?? dataGridDefaults.hideRefreshWithPager ?? false) &&
            this.usePager();
    }

    /**
     * Returns the current grid title text.
     * @returns The title text, or null if no title is set.
     */
    getTitle(): string {
        if (!this.titleDiv) {
            return null;
        }

        return this.titleDiv.findFirst('.title-text').text();
    }

    /**
     * Places the title element of the grid when it is created: inside the grid, before its other contents, or where
     * the titleElement option says.
     * @param title - The title element, `div.grid-title`.
     */
    protected placeTitle(title: HTMLElement): void {
        const target = (this.options as DataGridOptions).titleElement;
        if (typeof target === "function") {
            target(title);
            return;
        }

        const parent = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
        if (parent)
            parent.appendChild(title);
        else
            this.domNode.prepend(title);
    }

    /**
     * Sets the grid title text, creating or removing the title element as needed.
     * @param value - The title text, or null to remove the title.
     */
    setTitle(value: RenderableContent) {
        if (value !== this.getTitle()) {
            if (value == null) {
                if (this.titleDiv) {
                    this.titleDiv.remove();
                    this.titleDiv = null;
                }
            }
            else {
                if (!this.titleDiv) {
                    this.titleDiv = Fluent(<div class="grid-title"><div class="title-text" /></div>);
                    this.placeTitle(this.titleDiv.getNode());
                }
                this.titleDiv.findFirst('.title-text').empty().append(value);
                this.renderSubtitle();
            }

            this.layout();
        }
    }

    /**
     * Sets a short subtitle under the title of the grid, e.g. the counts of its records. It is a `div.subtitle-text`
     * inside the title element, so it goes where the title goes, e.g. the header of the page, see
     * pageHeaderPlacement. A grid without a title shows it once it has one.
     * @param value - The subtitle, or null or an empty string to remove it.
     */
    setSubtitle(value: RenderableContent) {
        this._subtitle = value;
        if (this.titleDiv) {
            this.renderSubtitle();
            this.layout();
        }
    }

    private renderSubtitle() {
        const title = this.titleDiv?.getNode();
        if (!title)
            return;

        let subtitle = title.querySelector<HTMLElement>(":scope > .subtitle-text");
        if (this._subtitle == null || this._subtitle === "") {
            subtitle?.remove();
            return;
        }

        subtitle ??= title.appendChild(<div class="subtitle-text" /> as HTMLElement);
        Fluent(subtitle).empty().append(this._subtitle);
    }

    /**
     * Returns the item type key for this grid.
     * @returns The item type key.
     */
    protected getItemType(): string {
        return 'Item';
    }

    /**
     * Creates a formatter that renders a link to an item.
     * @param itemType - Item type key; defaults to the grid item type.
     * @param idField - Id field name; defaults to the grid id property.
     * @param text - Optional text formatter.
     * @param cssClass - Optional CSS class formatter.
     * @param encode - Whether to HTML-encode the link text.
     * @returns A formatter function.
     */
    protected itemLink(itemType?: string, idField?: string, text?: Format<TItem>,
        cssClass?: (ctx: FormatterContext) => string, encode: boolean = true): Format<TItem> {
        return SlickFormatting.itemLink(itemType ?? this.getItemType(), idField ?? this.getIdProperty(), text, cssClass, encode);
    }

    /** Renders an edit link for the item in current row. Returns a DocumentFragment for non-data rows, and an anchor element otherwise. */
    public EditLink = (props: {
        /** formatter context (contains item, value etc) */
        context?: FormatterContext,
        /** The id of the entity to link to. If not provided it will be taken from ctx.item[idField] */
        id?: string,
        /** The name of the field in item that contains the entity id. Defaults to idProperty. Used if id is not provided. */
        idField?: string,
        /** The item type to link to. Defaults to this.getItemType() */
        itemType?: string,
        /** Extra CSS class to add to the link element besides s-EditLink. Optional. */
        cssClass?: string,
        /** The tabindex to assign to the link, default is undefined */
        tabindex?: number,
        /** @deprecated Use tabindex. */
        tabIndex?: number,
        /** The link text. If not provided it will be taken from ctx.escape(ctx.value) */
        children?: any
    }): any => {
        let children = props.children;
        if (children == null && props.context != null) {
            children = props.context.value?.toString() ?? "";
        }

        if ((props?.context?.item as any)?.__nonDataRow ||
            (props.context?.purpose && skipEditLinkFormatPurposes.has(props.context.purpose))) {
            return <>{children}</>;
        }

        let id = props.id;
        if (id === void 0 && props.context?.item != null) {
            id = props.context.item[props.idField ?? this.getIdProperty()];
        }

        return EditLink({
            itemType: props.itemType ?? this.getItemType(),
            itemId: id,
            children: children,
            cssClass: props.cssClass,
            tabindex: props.tabindex ?? (props as any).tabIndex,
        })
    }

    /**
     * Returns the columns key used to load property items.
     * @returns The columns key, or null for none.
     */
    protected getColumnsKey(): string {
        return null;
    }

    /**
     * Returns the columns revision used to detect incompatible persisted column layouts.
     * @returns The columns revision number (0 means no revision).
     */
    protected getColumnsRevision(): number {
        return this.propertyItemsData?.revision || 0;
    }

    /**
     * Returns the property items for this grid.
     * @returns The property items.
     */
    protected getPropertyItems(): PropertyItem[] {
        return this.propertyItemsData?.items || [];
    }

    /**
     * Loads the property items data, either from script data or local items.
     * @returns The property items data.
     */
    protected getPropertyItemsData(): PropertyItemsData {
        const columnsKey = this.getColumnsKey();

        if (this.getColumnsKey === DataGrid.prototype.getColumnsKey &&
            this.getPropertyItems !== DataGrid.prototype.getPropertyItems &&
            !canLoadScriptData('Columns.' + columnsKey)) {
            return {
                items: this.getPropertyItems(),
                additionalItems: []
            }
        }


        if (columnsKey) {
            return getColumnsData(columnsKey);
        }

        return { items: [], additionalItems: [] };
    }

    /**
     * Asynchronously loads the property items data, which a grid that defers its initialization uses. A subclass that
     * gives its items by overriding only the sync {@link getPropertyItemsData}, or {@link getPropertyItems} without a
     * script to load, gets them here too, as the sync loader would.
     * @returns A promise resolving to the property items data.
     */
    protected async getPropertyItemsDataAsync(): Promise<PropertyItemsData> {
        if (this.getPropertyItemsData !== DataGrid.prototype.getPropertyItemsData &&
            this.getPropertyItemsDataAsync === DataGrid.prototype.getPropertyItemsDataAsync)
            return this.getPropertyItemsData();

        const columnsKey = this.getColumnsKey();
        if (this.getColumnsKey === DataGrid.prototype.getColumnsKey &&
            this.getPropertyItems !== DataGrid.prototype.getPropertyItems &&
            !canLoadScriptData('Columns.' + columnsKey))
            return { items: this.getPropertyItems(), additionalItems: [] };

        if (columnsKey) {
            return await getColumnsDataAsync(columnsKey);
        }

        return { items: [], additionalItems: [] };
    }

    /** @deprecated override createColumns */
    protected getColumns(): Column<TItem>[] {
        return this.createColumns();
    }

    /**
     * Wraps a column formatter with an edit link formatter.
     * @param column - Column to wrap.
     * @param item - Property item describing the edit link.
     */
    protected wrapFormatterWithEditLink(column: Column, item: PropertyItem) {
        const orgFormat = column.format;
        const itemType = item.editLinkItemType || null;
        const idField = item.editLinkIdField || null;
        const linkClass = item.editLinkCssClass || null;
        // a link to the record of the row itself, which the other such links of the row repeat
        const toOwnRecord = (!itemType || itemType === this.getItemType()) &&
            (!idField || idField === this.getIdProperty());
        if (toOwnRecord)
            (column as any)[ownRecordEditLink] = true;
        if (item.editLinkQuiet != null)
            (column as any)[quietEditLink] = !!item.editLinkQuiet;
        column.format = this.itemLink(itemType, idField,
            ctx => orgFormat != null ? orgFormat(ctx) : ctx.escape(),
            ctx => this.isQuietEditLinkColumn(ctx.column ?? column) ?
                (linkClass ? linkClass + " " : "") + "s-EditLink-quiet" : linkClass, /*encode*/false);

        if (idField) {
            column.referencedFields = column.referencedFields || [];
            column.referencedFields.push(idField);
        }
    }

    declare private primaryEditLinkCache: { columns: Column[], primary: Column };

    /**
     * Returns how the columns with an edit link to the record of their row show it, `"all"` for each as a link,
     * or `"primary"` for only the primary one, see `getPrimaryEditLinkColumn`, while the others are quiet links.
     * A column whose `EditLink` attribute sets `Quiet` (the `editLinkQuiet` of its property item) is quiet or a
     * full link as it says, in both. Defaults to `DataGrid.defaultOptions.editLinks`, which is `"all"` when not set.
     */
    protected getEditLinks(): "all" | "primary" {
        return dataGridDefaults.editLinks ?? "all";
    }

    /**
     * Returns the column whose edit link to the record of its row is shown as a link, when `getEditLinks` is
     * `"primary"`: the first visible one, in the order they are shown, so that another one takes its place when
     * it is hidden or moved. It is called again after the columns change. A column that is quiet by its
     * `EditLink` attribute is not one of them, while one that is a full link by it is, so that the ones after it
     * are quiet.
     * @param columns - The visible columns with an edit link to the record of their row, which are not quiet by
     * their attribute, in the order shown.
     * @returns The primary column, or null for none.
     */
    protected getPrimaryEditLinkColumn(columns: Column[]): Column {
        return columns[0] ?? null;
    }

    /**
     * Tells whether the edit link of a column is a quiet one: as its `EditLink` attribute says when it sets
     * `Quiet`, and otherwise when it links to the record of its row and is not the primary one, see `getEditLinks`.
     * @param column - The column.
     */
    protected isQuietEditLinkColumn(column: Column): boolean {
        const quiet: boolean = (column as any)?.[quietEditLink];
        if (quiet != null)
            return quiet;

        if (!(column as any)?.[ownRecordEditLink] || this.getEditLinks() !== "primary")
            return false;

        // the grid replaces the array of the visible columns when they change, e.g. are hidden, shown or reordered
        const columns = this._grid?.getColumns();
        if (!columns)
            return false;
        let cache = this.primaryEditLinkCache;
        if (cache?.columns !== columns) {
            cache = this.primaryEditLinkCache = {
                columns,
                primary: this.getPrimaryEditLinkColumn(columns.filter(x => (x as any)[ownRecordEditLink] && !(x as any)[quietEditLink]))
            };
        }
        return cache.primary !== column;
    }

    /**
     * Converts property items to grid columns, wrapping edit-link columns.
     * @param propertyItems - Property items to convert.
     * @returns The grid columns.
     */
    protected propertyItemsToColumns(propertyItems: PropertyItem[]): Column[] {
        const columns = PropertyItemColumnConverter.toColumns(propertyItems);
        for (let i = 0; i < propertyItems.length; i++) {
            const item = propertyItems[i];
            if (item.editLink) {
                this.wrapFormatterWithEditLink(columns[i], item);
            }
        }
        return columns;
    }

    /**
     * Returns the SleekGrid options for this grid.
     * @returns Grid options.
     */
    protected getSlickOptions(): GridOptions {
        const opt: GridOptions = {};
        opt.multiSelect = false;
        opt.multiColumnSort = true;
        opt.enableCellNavigation = false;
        // with a shared one, a click in the grid of a dialog ends the edit whose editor opened the dialog
        opt.editorLock = dataGridDefaults.editorLock?.(this) ?? new EditorLock();
        if (!getjQuery()) {
            opt.emptyNode = Fluent.empty;
            opt.removeNode = Fluent.remove;
        }
        if (DataGrid.defaultRowHeight)
            opt.rowHeight = DataGrid.defaultRowHeight;
        return opt;
    }

    /**
     * Locks the view against population.
     */
    protected populateLock(): void {
        this.view.populateLock();
    }

    /**
     * Unlocks the view population.
     */
    protected populateUnlock(): void {
        this.view.populateUnlock();
    }

    /**
     * Determines whether the grid can load data, notifying onCanSubmit subscribers.
     * @returns True when the grid can load.
     */
    protected getGridCanLoad(): boolean {
        const e: DataGridSubmitEvent = { dataGrid: this, cancel: false };
        this.onCanSubmit.notify(e);
        if (e.cancel)
            return false;

        return true;
    }

    /**
     * Prepares submit arguments in this.view.params by calling this.view.onSubmit if available, or this.handleViewSubmit if not.
     * Note that if getGridCanLoad returns false, the prepared arguments might be in an incomplete state.
     * @returns True when the submit should proceed.
     */
    public prepareSubmit(): boolean {
        if (this.view?.onSubmit) {
            const result = this.view.onSubmit(this.view);
            return result == null || !!result;
        }

        return this.handleViewSubmit();
    }

    /**
     * Refreshes the grid data, waiting for visibility if configured to do so.
     */
    public refresh() {
        // a grid that defers its initialization populates itself once it is initialized
        if (!this.initialized)
            return;

        if (!this.populateWhenVisible()) {
            this.internalRefresh();
            return;
        }
        if (Fluent.isVisibleLike(this.slickContainer.getNode())) {
            this.slickContainer.data("needsRefresh", null);
            this.internalRefresh();
            return;
        }
        this.slickContainer.data("needsRefresh", "true");
    }

    /**
     * Refreshes the grid if a refresh was requested while hidden.
     */
    protected refreshIfNeeded(): void {
        if (!!this.slickContainer.data("needsRefresh")) {
            this.slickContainer.data('needsRefresh', null);
            this.internalRefresh();
        }
    }

    /**
     * Performs the actual data refresh by populating the view.
     */
    protected internalRefresh(): void {
        this.view.populate();
    }

    declare private _readonly: boolean;

    /**
     * Whether the grid is in read-only mode.
     * @returns `true` if read-only, otherwise `false`.
     */
    public get readOnly(): boolean {
        return this.get_readOnly();
    }

    /**
     * Sets whether the grid is in read-only mode.
     * @param value - `true` to enable read-only mode, `false` to disable.
     */
    public set readOnly(value: boolean) {
        this.set_readOnly(value);
    }

    /**
     * Returns whether the grid is in read-only mode.
     * @returns True when read-only.
     */
    public get_readOnly() {
        return !!this._readonly;
    }

    /**
     * Sets whether the grid is in read-only mode and updates the interface.
     * @param value - True to enable read-only mode.
     */
    public set_readOnly(value: boolean) {
        if (!!this._readonly != !!value) {
            this._readonly = !!value;
            this.updateInterface();
            // the cells may look different when they can be edited, e.g. the booleans
            if (this.sleekGrid?.getOptions?.().editable)
                this.sleekGrid.invalidate();
        }
    }

    /**
     * Updates the toolbar interface to reflect the current grid state.
     */
    public updateInterface() {
        this.toolbar && this.toolbar.updateInterface();
    }

    /**
     * Returns the row definition for this grid.
     * @returns The row definition, or null for none.
     */
    protected getRowDefinition(): IRowDefinition {
        return null;
    }

    declare private _localTextDbPrefix: string;

    /**
     * Returns the local text database prefix for this grid.
     * @returns The local text db prefix.
     */
    protected getLocalTextDbPrefix(): string {

        if (this._localTextDbPrefix != null)
            return this._localTextDbPrefix;

        this._localTextDbPrefix = this.getLocalTextPrefix() ?? '';
        if (this._localTextDbPrefix.length > 0 && !this._localTextDbPrefix.endsWith('.'))
            this._localTextDbPrefix = 'Db.' + this._localTextDbPrefix + '.';

        return this._localTextDbPrefix;
    }

    /**
     * Returns the local text prefix for this grid.
     * @returns The local text prefix, or undefined.
     */
    protected getLocalTextPrefix(): string {
        const rowDefinition = this.getRowDefinition();
        if (rowDefinition)
            return rowDefinition.localTextPrefix;

        return void 0;
    }

    declare private _idProperty: string;

    /**
     * Returns the id property name for this grid.
     * @returns The id property name.
     */
    protected getIdProperty(): string {
        if (this._idProperty != null)
            return this._idProperty;

        const rowDefinition = this.getRowDefinition();
        if (rowDefinition)
            return this._idProperty = rowDefinition.idProperty ?? '';

        return this._idProperty = 'ID';
    }

    /**
     * Returns the is-deleted property name for this grid.
     * @returns The is-deleted property name, or undefined.
     */
    protected getIsDeletedProperty(): string {
        return this.getRowDefinition()?.isDeletedProperty;
    }

    declare private _isActiveProperty: string;

    /**
     * Returns the is-active property name for this grid.
     * @returns The is-active property name.
     */
    protected getIsActiveProperty(): string {
        if (this._isActiveProperty != null)
            return this._isActiveProperty;

        const rowDefinition = this.getRowDefinition();
        if (rowDefinition)
            return this._isActiveProperty = rowDefinition.isActiveProperty ?? '';

        return this._isActiveProperty = '';
    }

    /**
     * Resizes the underlying grid canvas.
     */
    protected resizeCanvas(): void {
        this._grid?.resizeCanvas();
    }

    /**
     * Refreshes the grid when a sub-dialog reports a data change.
     */
    protected subDialogDataChange(): void {
        this.refresh();
    }

    /**
     * Adds a separator to the quick filter bar.
     */
    protected addFilterSeparator(): void {
        this.ensureQuickFilterBar().addSeparator();
    }

    /**
     * Resolves a localized text using the grid's local text db prefix.
     * @param getKey - Callback that builds the text key from the prefix.
     * @returns The localized text, or null if not found.
     */
    protected determineText(getKey: (prefix: string) => string) {
        const localTextPrefix = this.getLocalTextDbPrefix();
        if (localTextPrefix) {
            const local = tryGetText(getKey(localTextPrefix));
            if (local != null) {
                return local;
            }
        }

        return null;
    }

    /**
     * Adds a quick filter to the quick filter bar.
     * @param opt - Quick filter definition.
     * @returns The created widget instance.
     */
    protected addQuickFilter<TWidget extends Widget<any>, P>(opt: QuickFilter<TWidget, P>): TWidget {
        return this.ensureQuickFilterBar().add(opt);
    }

    /**
     * Adds a date range quick filter for the specified field.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns The created date editor.
     */
    protected addDateRangeFilter(field: string, title?: string): DateEditor {
        return this.ensureQuickFilterBar().addDateRange(field, title);
    }

    /**
     * Creates a date range quick filter definition.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns A quick filter definition.
     */
    protected dateRangeQuickFilter(field: string, title?: string) {
        return QuickFilterBar.dateRange(field, title);
    }

    /**
     * Adds a date-time range quick filter for the specified field.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns The created date-time editor.
     */
    protected addDateTimeRangeFilter(field: string, title?: string) {
        return this.ensureQuickFilterBar().addDateTimeRange(field, title);
    }

    /**
     * Creates a date-time range quick filter definition.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns A quick filter definition.
     */
    protected dateTimeRangeQuickFilter(field: string, title?: string) {
        return QuickFilterBar.dateTimeRange(field, title);
    }

    /**
     * Adds a boolean quick filter for the specified field.
     * @param field - Field name.
     * @param title - Optional display title.
     * @param yes - Optional text for the true option.
     * @param no - Optional text for the false option.
     * @returns The created select editor.
     */
    protected addBooleanFilter(field: string, title?: string, yes?: string, no?: string): SelectEditor {
        return this.ensureQuickFilterBar().addBoolean(field, title, yes, no);
    }

    /**
     * Creates a boolean quick filter definition.
     * @param field - Field name.
     * @param title - Optional display title.
     * @param yes - Optional text for the true option.
     * @param no - Optional text for the false option.
     * @returns A quick filter definition.
     */
    protected booleanQuickFilter(field: string, title?: string, yes?: string, no?: string) {
        return QuickFilterBar.boolean(field, title, yes, no);
    }

    /**
     * Invokes the quick filter submit handlers with the current view params.
     */
    protected invokeSubmitHandlers() {
        if (this.quickFiltersBar != null) {
            this.quickFiltersBar.onSubmit(this.view.params);
        }
    }

    /**
     * Handles quick filter changes by persisting settings and refreshing.
     * @param e - Change event.
     */
    protected quickFilterChange(e: Event) {
        this.persistSettings();
        this.view && (this.view.seekToPage = 1);
        this.refresh();
    }

    /**
     * Returns the storage used for grid persistence.
     * @returns The persistence storage.
     */
    protected getPersistenceStorage(): SettingStorage {
        if ((this as any).getPersistanceStorage) return (this as any).getPersistanceStorage(); // compat

        return DataGrid.defaultPersistenceStorage;
    }

    /**
     * Returns the key used to store grid settings.
     * @returns The persistence key.
     */
    protected getPersistenceKey(): string {
        if ((this as any).getPersistanceKey) return (this as any).getPersistanceKey(); // compat

        let key = 'GridSettings:';
        const path = getWindowLocation().pathname;
        if (path) {
            key += path.substring(1).split(String.fromCharCode(47)).slice(0, 2).join('/') + ':';
        }

        key += getTypeFullName(getInstanceType(this));
        return key;
    }

    /**
     * Returns the default persistence flags for this grid. Restore options apply to automatic storage restores.
     * @returns Grid persistence flags.
     */
    protected gridPersistenceFlags(): GridPersistenceFlags {
        if ((this as any).gridPersistanceFlags) return (this as any).gridPersistanceFlags(); // compat

        return {};
    }

    /**
     * Retrieves the persisted grid settings from storage.
     * @returns The persisted settings, or a promise resolving to them.
     */
    protected getPersistedSettings(): PersistedGridSettings | Promise<PersistedGridSettings> {
        const storage = this.getPersistenceStorage();
        if (storage == null)
            return null;

        function fromJson(json: string) {
            json = json?.trim();
            if (json?.startsWith('{') && json.endsWith('}')) {
                try {
                    return JSON.parse(json);
                }
                catch (e) {
                    console.warn("The saved settings of the grid are not valid, so they are not used.", e);
                }
            }
            return null;
        }

        const jsonOrPromise = storage.getItem(this.getPersistenceKey());
        if ((jsonOrPromise as any)?.then)
            return (jsonOrPromise as Promise<string>).then(json => fromJson(json));

        return fromJson(jsonOrPromise as string);
    }

    /**
     * Restores grid settings from the given settings or from storage.
     * @param settings - Optional settings to restore; defaults to persisted settings.
     * @param flags - Optional flags; storage restores show new visible columns and reset the layout on a revision mismatch unless restoreOptions say otherwise.
     * @returns Void or a promise that resolves when restoration completes.
     */
    protected restoreSettings(settings?: PersistedGridSettings, flags?: GridPersistenceFlags): void | Promise<void> {
        if (settings != null)
            return this.restoreSettingsFrom(settings, flags);

        const flagsDefault = this.gridPersistenceFlags();
        const personalFlags: GridPersistenceFlags = {
            ...flagsDefault,
            ...flags,
            restoreOptions: {
                newVisibleColumns: flags?.restoreOptions?.newVisibleColumns ??
                    flagsDefault?.restoreOptions?.newVisibleColumns,
                onRevisionMismatch: flags?.restoreOptions?.onRevisionMismatch ??
                    flagsDefault?.restoreOptions?.onRevisionMismatch
            }
        };
        const restoreAutomatic = (s: PersistedGridSettings) => {
            this.automaticFlags = personalFlags;
            try {
                this.restoreSettingsFrom(s, personalFlags);
            }
            finally {
                this.automaticFlags = null;
            }
        };
        // the grid works without its saved settings, e.g. when their service can't be reached, and doesn't replace them then
        const failed = (e: any) => {
            this.settingsUnreadable = true;
            console.warn("The saved settings of the grid could not be read.", e);
        };
        let settingsOrPromise: PersistedGridSettings | Promise<PersistedGridSettings>;
        try {
            settingsOrPromise = this.getPersistedSettings();
        }
        catch (e) {
            failed(e);
            return;
        }
        if ((settingsOrPromise as any)?.then)
            return (settingsOrPromise as Promise<PersistedGridSettings>).then(restoreAutomatic, failed);

        restoreAutomatic(settingsOrPromise as PersistedGridSettings);
    }

    /**
     * Restores grid state from a persisted settings snapshot.
     * @param settings - The settings to restore.
     * @param flags - Optional flags; direct restores keep the snapshot as is unless restoreOptions say otherwise.
     */
    protected restoreSettingsFrom(settings: PersistedGridSettings, flags?: GridPersistenceFlags): void {
        // set by restoreSettings for its own call only; overrides of this method may not pass the arguments through
        const automaticFlags = this.automaticFlags;
        this.automaticFlags = null;
        const automatic = automaticFlags != null;
        if (automatic && flags && flags !== automaticFlags) {
            flags = {
                ...automaticFlags,
                ...flags,
                restoreOptions: {
                    ...automaticFlags.restoreOptions,
                    ...flags.restoreOptions,
                    newVisibleColumns: flags.restoreOptions?.newVisibleColumns ??
                        automaticFlags.restoreOptions?.newVisibleColumns,
                    onRevisionMismatch: flags.restoreOptions?.onRevisionMismatch ??
                        automaticFlags.restoreOptions?.onRevisionMismatch
                }
            };
        }
        else
            flags ??= automaticFlags ?? undefined;
        if (!this._grid || !settings)
            return;

        const view = this.view;
        // the list is asked for after the first restore anyway
        const skipPopulate = automatic && !this.populatedInitially;
        view.beginUpdate();
        view.populateLock?.();
        this.restoringSettings++;
        try {

            const flagsDefault = this.gridPersistenceFlags();
            const directFlagsDefault: GridPersistenceFlags = { ...flagsDefault };
            delete directFlagsDefault.restoreOptions;
            const event: DataGridPersistenceEvent = {
                after: false,
                dataGrid: this,
                flagsArgument: flags,
                flagsDefault,
                flagsToUse: flags || directFlagsDefault,
                restoring: true,
                persisting: false,
                automaticRestore: automatic,
                settings,
            };

            this.onPersistence.notify(event);
            event.flagsToUse ??= directFlagsDefault;

            let flagsToUse = event.flagsToUse;
            if (automatic) {
                const options = flagsToUse.restoreOptions;
                flagsToUse = {
                    ...flagsToUse,
                    restoreOptions: {
                        ...options,
                        newVisibleColumns: options?.newVisibleColumns ?? true,
                        onRevisionMismatch: options?.onRevisionMismatch ?? "reset"
                    }
                };
            }

            event.flagsToUse = flagsToUse;

            const restoreResult = restoreSettingsFrom({
                automatic,
                columnsRevision: this.getColumnsRevision(),
                filterStore: this.filterBar?.get_store(),
                flags: flagsToUse,
                includeDeletedToggle: this.getIncludeDeletedToggle(),
                initialColumns: this.initialSettings?.columns,
                quickFiltersDiv: this.quickFiltersDiv?.getNode(),
                sleekGrid: this._grid,
                settings: event.settings,
                toolbarNode: this.toolbar?.domNode,
                uniqueName: this.uniqueName,
                view: this.view
            });

            event.columnLayoutReset = restoreResult.columnLayoutReset;
            event.columnWidthsRestored = restoreResult.columnWidthsRestored;
            event.after = true;
            this.onPersistence.notify(event);
        }
        finally {
            this.restoringSettings--;
            view.endUpdate();
            view.populateUnlock?.(skipPopulate);
        }
    }

    private _persistenceLock: number = 0;

    /**
     * Increments the persistence lock, preventing settings from being persisted.
     */
    public persistenceLock() {
        this._persistenceLock++;
    }

    /**
     * Decrements the persistence lock.
     */
    public persistenceUnlock() {
        this._persistenceLock--;
    }

    /**
     * Persists the current grid settings to storage.
     * @param flags - Optional persistence flags.
     * @returns Void or a promise that resolves when the write completes.
     */
    public persistSettings(flags?: GridPersistenceFlags): void | Promise<void> {
        if (this._persistenceLock > 0 || this.settingsUnreadable)
            return;

        const storage = this.getPersistenceStorage();
        if (!storage) {
            return;
        }

        const settings = this.getCurrentSettings(flags);
        return storage.setItem(this.getPersistenceKey(), JSON.stringify(settings));
    }

    /**
     * Resets the grid to its initial settings, the ones it had before its saved settings were restored, e.g. its
     * columns, their widths, the sorting, the quick filters with their initial values, the filters and the quick search,
     * and deletes its saved settings, so that they are not restored the next time, and loads its rows again.
     * @returns Void or a promise that resolves when the saved settings are deleted.
     */
    public resetSettings(): void | Promise<void> {
        const initial = this.initialSettings;
        this.settingsUnreadable = false;
        if (initial) {
            // the quick search is empty in the beginning, and it is not in the initial settings
            this.restoreSettingsFrom({
                ...initial, quickSearchText: "", quickSearchField: null, flags: { ...initial.flags, quickSearch: true }
            }, {
                columnPinning: true,
                columnWidths: true,
                columnVisibility: true,
                sortColumns: true,
                filterItems: true,
                quickFilters: true,
                quickFilterText: true,
                quickSearch: true,
                includeDeleted: true,
                restoreOptions: { newVisibleColumns: false, onRevisionMismatch: null }
            });
        }

        // a storage without removeItem gets a null, which it may delete, or keeps as a value that is not restored
        const storage = this.getPersistenceStorage();
        const key = this.getPersistenceKey();
        const deleted = typeof storage?.removeItem === "function" ? storage.removeItem(key) : storage?.setItem(key, null);
        this.view && (this.view.seekToPage = 1);
        this.refresh();
        return deleted;
    }

    /**
     * Returns the current grid settings snapshot.
     * @param flags - Optional persistence flags.
     * @returns The current grid settings.
     */
    public getCurrentSettings(flags?: GridPersistenceFlags) {

        const flagsDefault = this.gridPersistenceFlags();
        const event: DataGridPersistenceEvent = {
            after: false,
            dataGrid: this,
            flagsArgument: flags,
            flagsDefault,
            flagsToUse: { ...(flags || flagsDefault) },
            restoring: false,
            persisting: true,
            columnResized: this.persistingColumnResize,
            settings: null
        }

        this.onPersistence.notify(event);
        event.flagsToUse ??= event.flagsDefault;

        event.settings = getCurrentSettings({
            columnsRevision: this.getColumnsRevision(),
            filterStore: this.filterBar?.get_store(),
            flags: event.flagsToUse,
            includeDeletedToggle: this.getIncludeDeletedToggle(),
            quickFiltersDiv: this.quickFiltersDiv?.getNode(),
            sleekGrid: this._grid,
            toolbarNode: this.toolbar?.domNode,
            uniqueName: this.uniqueName
        });
        event.after = true;
        this.onPersistence.notify(event);
        return event.settings;
    }

    /**
     * Returns the root DOM element of the grid widget.
     * @returns The grid container element.
     */
    getElement(): HTMLElement {
        return this.domNode;
    }

    /**
     * Returns the underlying SleekGrid instance.
     * @returns The grid instance.
     */
    getGrid(): ISleekGrid<TItem> {
        return this._grid;
    }

    /**
     * The underlying SleekGrid instance.
     * @returns The current SleekGrid instance.
     */
    public get sleekGrid() { return this._grid; }
    /**
     * Sets the underlying SleekGrid instance.
     * @param value - SleekGrid instance to set.
     */
    protected set sleekGrid(value: ISleekGrid<TItem>) { this._grid = value; }

    /**
     * @deprecated Use `sleekGrid` or `getGrid()`.
     * @returns The underlying SleekGrid instance.
     */
    public get slickGrid() { return this._grid; }

    /**
     * Returns the remote view used for paging and server communication.
     * @returns The remote view instance.
     */
    getView(): IRemoteView<TItem> {
        return this.view;
    }

    /**
     * Returns the filter store owned by the grid.
     * @returns The filter store, or null if no filter bar exists.
     */
    getFilterStore(): FilterStore {
        return (this.filterBar == null) ? null : this.filterBar.get_store();
    }

    /**
     * All columns including hidden ones.
     * @returns All columns from the underlying SleekGrid.
     */
    public get allColumns(): Column[] { return this._grid?.getAllColumns() }
    /** The currently visible columns. */
    public get columns() { return this._grid?.getColumns(); }
    /** The initial persisted settings captured at startup. */
    public get initialSettings() { return this._initialSettings; }
    /** Sets the initial persisted settings. */
    protected set initialSettings(value: PersistedGridSettings) { this._initialSettings = value; }

    /**
     * @deprecated Use `defaultPersistenceStorage` — this has a typo.
     * @returns The current persistence storage.
     */
    public static get defaultPersistanceStorage(): SettingStorage { return DataGrid.defaultOptions.persistenceStorage; }
    /**
     * @deprecated Use `defaultPersistenceStorage` — this has a typo.
     * @param value - Persistence storage to set.
     */
    public static set defaultPersistanceStorage(value: SettingStorage) { DataGrid.defaultOptions.persistenceStorage = value; }
}

/**
 * Base event arguments for data grid events.
 */
export interface DataGridEvent {
    /** The data grid that raised the event. */
    dataGrid: DataGrid<any>;
}

/** Event raised when the grid data changes. */
export type DataGridChangeEvent = DataGridEvent;
/** Event raised after the grid is initialized. */
export type DataGridInitEvent = DataGridEvent;


/**
 * Event raised to determine whether the grid view submit should proceed.
 */
export interface DataGridSubmitEvent extends DataGridEvent {
    /** When true, the submit is cancelled. */
    cancel?: boolean;
}

/**
 * Event raised while filtering items in the view.
 * @typeParam TItem - Row type displayed in the grid.
 */
export interface DataGridFilteringEvent<TItem = any> extends DataGridEvent {
    /** The item being filtered. */
    item: TItem;
    /** Whether the item matches the filter; subscribers may change this. */
    isMatch: boolean;
    /** Whether an item that is only hidden under a collapsed row, e.g. of a tree, is a match. */
    ignoreCollapsed?: boolean;
}

/**
 * Event raised when the view processes a list response.
 * @typeParam TItem - Row type displayed in the grid.
 */
export interface DataGridProcessEvent<TItem> extends DataGridEvent {
    /** The list response being processed. */
    response: ListResponse<TItem>;
}

