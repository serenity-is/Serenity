import { convertCompatFormatter, EventEmitter, Group, GroupItemMetadataProvider, GroupTotals, IGroupTotals, ISleekGrid, ItemMetadata, type FormatterContext, type NonDataRow } from "@serenity-is/sleekgrid";
import { AggregateBy, AggregateGroup, AggregateType, Culture, GroupBy, ListRequest, ListResponse, PagerTexts, serviceCall, ServiceOptions, ServiceResponse } from "../base";
import { AggregateFormatting } from "./aggregateformatting";
import { IAggregator } from "./aggregators";
import { CancellableViewCallback, IRemoteView, PagingInfo, RemoteViewAjaxCallback, RemoteViewFilter, RemoteViewProcessCallback } from "./iremoteview";
import { GroupInfo, PagingOptions, SummaryOptions } from "./slicktypes";

/**
 * Arguments for RemoteView data events.
 */
export interface ArgsRemoteView {
    /** The data view that raised the event. */
    dataView: IRemoteView;
}

/**
 * Arguments for group expand/collapse events.
 */
export interface ArgsGroupToggle extends ArgsRemoteView {
    /** The grouping key of the toggled group. */
    groupingKey: string;
    /** The grouping level of the toggled group (0-based). */
    level: number;
}

/**
 * Arguments for paging info changed events.
 */
export interface ArgsPagingInfo extends ArgsRemoteView {
    /** The current paging information. */
    pagingInfo: PagingInfo;
}

/**
 * Arguments for row count changed events.
 */
export interface ArgsRowCountChanged extends ArgsRemoteView {
    /** Previous row count. */
    previous: number;
    /** Current row count. */
    current: number;
}

/**
 * Arguments for rows changed events.
 */
export interface ArgsRowsChanged extends ArgsRemoteView {
    /** Indices of the rows that changed. */
    rows: number[];
}

/**
 * Arguments for rows or row-count changed events.
 */
export interface ArgsRowsOrCountChanged extends ArgsRemoteView {
    /** Indices of the rows that changed. */
    rowsDiff: number[];
    /** Previous row count before the change. */
    previousRowCount: number;
    /** Current row count after the change. */
    currentRowCount: number;
    /** Whether the row count changed. */
    rowCountChanged: boolean;
    /** Whether any rows changed. */
    rowsChanged: boolean;
}

/**
 * Arguments for the recalc rows event.
 */
export interface ArgsRecalcRows extends ArgsRemoteView {
    /** Rows before recalculation. */
    oldRows: any[];
    /** Rows after recalculation. */
    newRows: any[];
}

const groupingDelimiter = ':|:';

/** Row stripes: none for group header and totals rows, even and odd for data rows. */
const stripeNone = 0, stripeEven = 1, stripeOdd = 2;

/** Gets the stripe of a row, which is by its index when there are no grouped stripes. */
function stripeAt(stripes: Uint8Array, row: number): number {
    return stripes ? (stripes[row] ?? stripeNone) : (row % 2 == 1 ? stripeOdd : stripeEven);
}

function stripeName(stripe: number): "odd" | "even" | null {
    return stripe === stripeOdd ? "odd" : stripe === stripeEven ? "even" : null;
}

/**
 * Counts data rows from the last group header or totals row, so every group starts with an odd row. A custom
 * row, see {@link ICustomViewRow}, has no stripe and does not restart the count, so the rows after it keep
 * the stripes they would have without it.
 */
function getGroupedRowStripes(rows: any[]): Uint8Array {
    const stripes = new Uint8Array(rows.length);
    for (let i = 0, n = 0, l = rows.length; i < l; i++) {
        if ((rows[i] as NonDataRow)?.__nonDataRow) {
            if (!isCustomViewRow(rows[i]))
                n = 0;
            continue;
        }
        stripes[i] = n++ % 2 == 1 ? stripeOdd : stripeEven;
    }
    return stripes;
}

/**
 * A row that a handler of {@link RemoteView.onRecalcRows} adds to the rows of a view, e.g. the details of an
 * expanded record under its row. It is not a record: it has no id, no stripe, and is left out of the items.
 * The view compares such rows by reference, so a handler that returns the same object for a row that did
 * not change keeps the grid from rendering it again.
 */
export interface ICustomViewRow {
    /** Marks the row as one that is not a record, like the group and totals rows. */
    __nonDataRow: true;
    /** Marks the row as a custom one, which is not a group or a totals row either. */
    __customViewRow: true;
    /** Returns the metadata of the row, e.g. its css classes, column spans and format, instead of the one of the view. */
    getItemMetadata?(row: number): ItemMetadata;
}

/** Whether a row of a view is a custom row, see {@link ICustomViewRow}. */
export function isCustomViewRow(row: any): row is ICustomViewRow {
    return row != null && (row as ICustomViewRow).__customViewRow === true;
}

/** Compares two values for sorting: the empty ones come first, and texts are compared by the rules of the culture. */
function compareValues(a: any, b: any): number {
    const aEmpty = a == null || a === "", bEmpty = b == null || b === "";
    if (aEmpty || bEmpty)
        return aEmpty === bEmpty ? 0 : aEmpty ? -1 : 1;
    if (typeof a === "string" && typeof b === "string" && Culture.stringCompare)
        return Math.sign(Culture.stringCompare(a, b));
    return a > b ? 1 : a < b ? -1 : 0;
}

/** The default order of groups, which RemoteView reverses for a field that is sorted descending. */
function compareGroups(this: void, a: any, b: any): number {
    return compareValues(a.value, b.value);
}

/**
 * A data view that supports remote data loading, sorting, filtering, grouping, and paging.
 * Extends the functionality of SleekGrid's DataView with server-side data operations.
 */
export class RemoteView<TItem = any> implements IRemoteView<TItem> {
    private contentType: string;
    private dataType: string;
    private errormsg: string;
    private errorMessage: string = null;
    private filter: RemoteViewFilter<TItem>;
    private filterCache: any[] = [];
    private filteredItems: TItem[] = [];
    private grandAggregators: IAggregator[];
    private grandTotals: IGroupTotals;
    /**
     * The aggregates that were asked from the server with the last request, which the server totals are for. It is null when the
     * view hasn't asked, e.g. before the first request, or when it is not asking.
     */
    private sent: { aggregates: AggregateBy[], groupBy: GroupBy[] } | null = null;
    /** The sort of the last request, which is null before the first one. */
    private sentSort: string | null = null;
    /** The aggregates the server calculated from all the rows of the last response, if it did. */
    private serverTotals: AggregateGroup = null;
    private groupingInfos: GroupInfo<TItem>[] = [];
    private groupItemMetadataProvider: GroupItemMetadataProvider;
    private groups: Group<TItem>[] = [];
    private idProperty: string;
    private idxById: Record<any, number> = Object.create(null);
    private itemMetadataCallback?: (item?: TItem, row?: number) => ItemMetadata<TItem>;
    private items: TItem[] = [];
    /**
     * Whether the first cell of the data rows inside a group is indented, see
     * {@link RemoteViewOptions.indentDataRows}. It is passed to the group item metadata
     * provider the view creates, leaving it undefined keeps the provider defaults.
     */
    private indentDataRows: boolean;
    /**
     * Where the totals of a group are shown when its grouping doesn't say, see
     * {@link RemoteViewOptions.displayTotalsRow}.
     */
    private displayTotalsRow: boolean | "groupheader";
    private loading: AbortController | boolean = false;
    private localSort: boolean;
    private method: string;
    /** The page of the rows of the view, which a view that doesn't page by them, e.g. one appending the rows, keeps as 1. */
    protected page = 1;
    private populateCalls = 0;
    private populateLocks = 0;
    private prevRefreshHints: any = {};
    private refreshHints: any = {};
    private rows: (TItem | Group | GroupTotals)[] = [];
    /** Stripes of the rows while grouping (see {@link getRowStripe}), null when rows are striped by index. */
    private rowStripes: Uint8Array = null;
    private rowsById: Record<any, number> = null;
    private rowsPerPage: number;
    private actualRowsPerPage: number = null;
    private sortAsc = true;
    private sortComparer: any;
    private suspend = 0;
    private destroyed = false;
    private toggledGroupsByLevel: any[] = [];
    /** The total number of the rows, or the number of the ones known so far when paging is indeterminate. */
    protected totalCount: number = null;
    private totalRows = 0;
    private updated: Record<string, boolean> = null;

    /** Additional parameters to send with service requests. */
    public params: Record<string, any>;
    /**
     * Whether to ask the server to calculate the aggregates of the summary options, e.g. the totals of the grid footer, from all
     * the rows the request matches, instead of calculating them from the rows of the current page. A server that doesn't
     * support it doesn't return them, in which case the view calculates them from its rows as usual. The
     * aggregators that the server can't calculate, like the weighted average, are also calculated from the rows.
     */
    public serverAggregates: boolean;
    /**
     * Whether the view pages without knowing the total number of the rows, which is slow to count for large tables. It asks the
     * server whether there are more rows after the page, instead of their count, so the pager can only go to the next page
     * while there are more. The total count of its paging info is then only the number of the rows known so far, see
     * {@link PagingInfo.indeterminate}.
     */
    public indeterminatePaging: boolean;
    /** Whether there are more rows after the ones of the view, which is only known when paging is indeterminate. */
    protected more: boolean = false;
    /** Whether the server totals of the previous request are kept for the one that is loading, see {@link keepServerTotals}. */
    private totalsKept = false;
    /** The page number to seek to when loading data. */
    public seekToPage: number;
    /** Sort expressions for the data (e.g. "Name" or "Name desc"). */
    public sortBy: string[];
    /** The URL of the service endpoint for data requests. */
    public url: string;

    /** Callback invoked before AJAX calls are made. */
    public onAjaxCall: RemoteViewAjaxCallback<TItem>;
    /** Callback invoked to process data received from the server. */
    public onProcessData: RemoteViewProcessCallback<TItem>;
    /** Callback invoked before submitting a request; return false to cancel. */
    public onSubmit: CancellableViewCallback<TItem>;
    /** Event fired when the underlying data changes. */
    public readonly onDataChanged = new EventEmitter<ArgsRemoteView>();
    /** Event fired when data loading completes. */
    public readonly onDataLoaded = new EventEmitter<ArgsRemoteView>();
    /** Event fired when data loading begins. */
    public readonly onDataLoading = new EventEmitter<ArgsRemoteView>();
    /** Event fired when a group is collapsed. */
    public readonly onGroupCollapsed = new EventEmitter<ArgsGroupToggle>();
    /** Event fired when a group is expanded. */
    public readonly onGroupExpanded = new EventEmitter<ArgsGroupToggle>();
    /** Event fired when paging information changes. */
    public readonly onPagingInfoChanged = new EventEmitter<ArgsPagingInfo>();
    /** Event fired when rows need to be recalculated. */
    public readonly onRecalcRows = new EventEmitter<ArgsRecalcRows>();
    /** Event fired when the row count changes. */
    public readonly onRowCountChanged = new EventEmitter<ArgsRowCountChanged>();
    /** Event fired when row indices change. */
    public readonly onRowsChanged = new EventEmitter<ArgsRowsChanged>();
    /** Event fired when rows or row count change. */
    public readonly onRowsOrCountChanged = new EventEmitter<ArgsRowsOrCountChanged>();

    /**
     * Creates a new RemoteView.
     * @param options - Configuration options for the view.
     */
    constructor(options: RemoteViewOptions<TItem>) {
        options ??= {}
        AggregateFormatting.initGridDefaults();
        this.groupItemMetadataProvider = options.groupItemMetadataProvider;
        this.indentDataRows = options.indentDataRows;
        this.displayTotalsRow = options.displayTotalsRow;
        this.localSort = options.localSort ?? false;
        this.serverAggregates = options.serverAggregates ?? false;
        this.indeterminatePaging = options.indeterminatePaging ?? false;

        this.idProperty = options.idField ?? 'id';
        this.contentType = options.contentType ?? "application/json";
        this.dataType = options.dataType ?? 'json';
        this.filter = options.filter ?? null;
        this.itemMetadataCallback = options.getItemMetadata;
        this.params = options.params ?? {};
        this.onSubmit = options.onSubmit ?? null;
        this.url = options.url || null;
        this.rowsPerPage = options.rowsPerPage || 0;
        this.seekToPage = options.seekToPage || 1;
        this.onAjaxCall = options.onAjaxCall || null;
        this.onProcessData = options.onProcessData || null;
        this.method = options.method || "POST";
        this.errormsg = options.errormsg;
        this.sortBy = typeof options.sortBy == "string" && options.sortBy !== "" ? [options.sortBy] : (options.sortBy || []);

        options.url && options.autoLoad && this.populate();
    }

    /** Default configuration for grouping information */
    static readonly groupingInfoDefaults: GroupInfo<any> = {
        comparer: compareGroups,
        aggregateEmpty: false,
        aggregateCollapsed: false,
        aggregateChildGroups: false,
        collapsed: false,
        displayTotalsRow: true,
        lazyTotalsCalculation: false,
        predefinedValues: []
    }

    /** Begins a batch update; suspends refresh until endUpdate is called. */
    public beginUpdate() {
        this.suspend++;
    }

    /** Ends a batch update and refreshes the view if outermost. */
    public endUpdate() {
        this.suspend--;
        if (this.suspend <= 0)
            this.refresh();
    }

    /**
     * Sets hints for the next refresh operation to optimize performance.
     * @param hints Object containing refresh hints like isFilterNarrowing, isFilterExpanding, etc.
     */
    public setRefreshHints(hints: any) {
        this.refreshHints = hints;
    }

    private updateIdxById(startingIndex?: number) {
        startingIndex = startingIndex || 0;
        let id: any;
        for (let i = startingIndex, l = this.items.length; i < l; i++) {
            id = (this.items[i] as any)[this.idProperty];
            if (id === undefined) {
                throw (`Each data element must implement a unique '${this.idProperty}' property. ` +
                    `Object at index '${i}' has no identity value: ${JSON.stringify(this.items[i])}`);
            }
            this.idxById[id] = i;
        }
    }

    private ensureIdUniqueness(): void {
        let id: any;
        for (let i = 0, l = this.items.length; i < l; i++) {
            id = (this.items[i] as any)[this.idProperty];
            if (id === undefined || this.idxById[id] !== i) {
                throw (`Each data element must implement a unique '${this.idProperty}' property. Object at index '${i}' ` +
                    (id == undefined ? "has no identity value: " : "has repeated identity value '" + id + "': ") +
                    JSON.stringify(this.items[i]));
            }
        }
    }

    /**
     * Gets all items in the view.
     * @returns Array of all items.
     */
    public getItems(): TItem[] {
        return this.items;
    }

    /**
     * Gets the name of the property used as the unique identifier for items.
     * @returns The ID property name.
     */
    public getIdPropertyName(): string {
        return this.idProperty;
    }

    /**
     * Sets the items in the view and optionally changes the ID property.
     * @param data - Array of items to set.
     * @param newIdProperty - Optional new ID property name.
     */
    public setItems(data: any[], newIdProperty?: string | boolean): void {
        if (newIdProperty != null && typeof newIdProperty == "string")
            this.idProperty = newIdProperty;

        this.items = this.filteredItems = data;
        if (this.localSort)
            this.sortItems();

        this.idxById = Object.create(null);
        this.rowsById = null;
        this.grandTotals = {};
        this.updateIdxById();
        this.ensureIdUniqueness();

        if (this.suspend) {
            this.recalc(this.items);
        }
        else {
            this.refresh();
        }

        this.onDataChanged.notify({ dataView: this }, null, this);
    }

    /**
     * Sets paging options and triggers a data reload if options changed.
     * @param args - The paging options to set.
     */
    public setPagingOptions(args: PagingOptions): void {
        let anyChange = false;

        if (args.rowsPerPage != undefined &&
            this.rowsPerPage != args.rowsPerPage) {
            this.rowsPerPage = args.rowsPerPage;
            this.actualRowsPerPage = null;
            anyChange = true;
        }

        if (args.page != undefined) {
            let newPage: number;
            const rowsPerPage = this.actualRowsPerPage || this.rowsPerPage;
            if (!rowsPerPage)
                newPage = 1;
            else if (this.totalCount == null)
                newPage = args.page;
            else
                newPage = Math.min(args.page, Math.ceil(this.totalCount / rowsPerPage) + 1);

            if (newPage < 1)
                newPage = 1;

            if (newPage != this.page) {
                this.seekToPage = newPage;
                anyChange = true;
            }
        }

        if (anyChange)
            this.populate();
    }

    /**
     * Gets the current paging information.
     * @returns Object containing paging state.
     */
    public getPagingInfo(): PagingInfo {
        return {
            rowsPerPage: this.rowsPerPage,
            actualRowsPerPage: this.actualRowsPerPage ?? this.rowsPerPage,
            page: this.page,
            totalCount: this.totalCount,
            indeterminate: this.indeterminatePaging || undefined,
            hasMore: this.indeterminatePaging ? this.more : undefined,
            loading: this.loading != null && this.loading != false,
            error: this.errorMessage,
            dataView: this
        };
    }

    private getSortComparer(): (a: any, b: any) => number {
        if (this.sortComparer != null)
            return this.sortComparer;

        const cols: string[] = [];
        const asc: boolean[] = [];
        const sorts = this.sortBy || [];
        for (const s of sorts) {
            if (s == null)
                continue;
            if (s.length > 5 && s.toLowerCase().substring(s.length - 5).toLowerCase() == ' desc') {
                asc.push(false);
                cols.push(s.substring(0, s.length - 5));
            }
            else {
                asc.push(true);
                cols.push(s);
            }
        }

        return function (this: void, a: any, b: any) {
            for (let i = 0, l = cols.length; i < l; i++) {
                const field = cols[i];
                const sign = asc[i] ? 1 : -1;
                const result = compareValues(a[field], b[field]) * sign;
                if (result != 0) {
                    return result;
                }
            }
            return 0;
        }
    }

    /**
     * Sorts the items using the specified comparer.
     * @param comparer - Optional custom comparer function.
     * @param ascending - Whether to sort in ascending order.
     */
    public sort(comparer?: (a: any, b: any) => number, ascending?: boolean): void {
        this.sortAsc = ascending;
        this.sortComparer = comparer;
        this.sortItems();
        this.idxById = Object.create(null);
        this.updateIdxById();
        this.refresh();
    }

    /** Sorts the items in place. The equal ones keep their order also in a descending sort. */
    private sortItems(): void {
        const descending = this.sortAsc === false;
        descending && this.items.reverse();
        this.items.sort(this.getSortComparer());
        descending && this.items.reverse();
    }

    /**
     * Gets whether local sorting is enabled.
     * @returns True if local sorting is enabled.
     */
    public getLocalSort(): boolean {
        return this.localSort;
    }

    /**
     * Sets whether to use local sorting.
     * @param value - Whether to enable local sorting.
     */
    public setLocalSort(value: boolean): void {
        if (this.localSort != value) {
            this.localSort = value;
            this.sort();
        }
    }

    /** Re-sorts the items using the current sort settings. */
    public reSort() {
        this.sort(this.sortComparer, this.sortAsc);
    }

    /**
     * Gets the filtered items (after applying the current filter).
     * @returns Array of filtered items.
     */
    public getFilteredItems(): TItem[] {
        return this.filteredItems;
    }

    /**
     * Gets the current filter function.
     * @returns The current filter function.
     */
    public getFilter() {
        return this.filter;
    }

    /**
     * Sets the filter function to apply to items.
     * @param filterFn - The filter function to apply.
     */
    public setFilter(filterFn: RemoteViewFilter<TItem>): void {
        this.filter = filterFn;
        this.refresh();
    }

    /**
     * Gets the current grouping configuration.
     * @returns Array of grouping information.
     */
    public getGrouping() {
        return this.groupingInfos;
    }

    /**
     * Sets summary/aggregation options for the view.
     * @param summary - Object containing aggregators and other summary options.
     */
    public setSummaryOptions(summary: SummaryOptions): void {
        this.grandAggregators = summary?.aggregators || [];
        this.grandTotals = {};

        this.setGrouping(this.groupingInfos || []);
    }

    /**
     * The totals of the server are for the aggregates and the groups that were asked for, so they are still good for the same ones,
     * e.g. when the summary options are set again for a request that is already sent. When they change, they are forgotten and
     * the server is asked again, as the rows it calculated them from are not on the page.
     */
    private syncServerAggregates(): void {
        // nothing was asked yet
        if (this.sentSort === null)
            return;

        const aggregatesChanged = this.sent !== null && JSON.stringify(this.getServerRequest()) !== JSON.stringify(this.sent);
        // the groups are of the rows of the page, so with paging they have to be the rows that follow in the order of the groups
        const sortChanged = this.rowsPerPage > 0 && JSON.stringify(this.getRequestSort()) !== this.sentSort;

        if (aggregatesChanged) {
            this.serverTotals = null;
            this.grandTotals = {};
        }

        if (((aggregatesChanged && this.serverAggregates) || sortChanged) && this.url)
            this.populate();
    }

    /**
     * Gets the grand totals for the view.
     * @returns The grand totals object.
     */
    public getGrandTotals(): IGroupTotals {
        this.grandTotals ??= {};

        if (!this.grandTotals.initialized) {
            this.grandAggregators ??= [];
            let agg: IAggregator, idx = this.grandAggregators.length;

            const server = this.getServerTotals();
            if (server)
                Object.assign(this.grandTotals, server);

            while (idx--) {
                agg = this.grandAggregators[idx];
                // what the server calculated is of all the rows, and not only of the ones of this page
                if (server && this.hasServerTotal(server, agg))
                    continue;

                agg.init();
                for (const item of this.items)
                    agg.accumulate(item);
                agg.storeResult(this.grandTotals);
            }
            this.grandTotals.initialized = true;
        }

        return this.grandTotals;
    }

    /**
     * Gets the totals the server calculated by the aggregate key, then the field, as the aggregators store them, or null when
     * the server totals can't be used. They can't when the filter of the view hides some of the rows, as the totals are of all of them.
     * A filter that hides none, like the one a grid always sets, doesn't matter.
     */
    private getServerTotals(): Record<string, Record<string, any>> {
        return this.canUseServerTotals() ? this.copyServerValues(this.serverTotals) : null;
    }

    private canUseServerTotals(): boolean {
        return this.serverAggregates && !!this.serverTotals &&
            !(this.filter && this.filteredItems.length !== this.items.length);
    }

    private copyServerValues(node: AggregateGroup): Record<string, Record<string, any>> {
        return RemoteView.copyServerValues(node);
    }

    /** The text that separates the values of the groups in the grouping key of a group, from the outermost one. */
    static readonly groupingDelimiter: string = groupingDelimiter;

    /**
     * Copies the values of a group of the server by the aggregate key, then the field, as the aggregators store them in the totals.
     * @param node - The group of the server, or its root for the totals of all the rows.
     * @returns The totals, or null when the group has no values.
     */
    static copyServerValues(node: AggregateGroup): Record<string, Record<string, any>> {
        if (!node?.Values)
            return null;

        const totals: Record<string, Record<string, any>> = {};
        for (const [key, byField] of Object.entries(node.Values))
            totals[key] = { ...byField };

        return totals;
    }

    /** Makes the value of a group the same as the key of its group of the server, which are null and undefined for a missing one. */
    static groupKeyText(value: any): string {
        if (value == null || value === "undefined" || value === "null")
            return "\u0002";
        // a date is the same with and without its milliseconds and time zone, which the rows have and the groups may not
        const date = typeof value === "string" ? /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d*?)0*)?Z?$/.exec(value) : null;
        return date ? date[1] + (date[2] ? "." + date[2] : "") : String(value);
    }

    /**
     * Gets the totals the server calculated for a group, which are of all of its rows, and not only the ones on the page, or
     * null when it has none. The group is found by its values from the outermost group, as the server returns the
     * groups by the fields of the groupings in the same order.
     */
    private getServerGroupTotals(group: Group<TItem>): Record<string, Record<string, any>> {
        return this.copyServerValues(this.getServerGroup(group));
    }

    /** Gets the group of the server for a group of the view, which is of all of its rows, or null when it has none. */
    private getServerGroup(group: Group<TItem>): AggregateGroup | null {
        if (!this.canUseServerTotals() || !this.sent?.groupBy.length)
            return null;

        return RemoteView.findServerGroup(this.serverTotals, group.groupingKey);
    }

    /**
     * Finds the group of the server for the grouping key of a group of a view, by its values from the outermost group, as
     * the server returns the groups by the fields of the groupings in the same order.
     * @param root - The aggregates of a response.
     * @param groupingKey - The grouping key of the group.
     * @returns The group of the server, or null when it has none.
     */
    static findServerGroup(root: AggregateGroup, groupingKey: string): AggregateGroup | null {
        let node = root;
        for (const part of String(groupingKey).split(groupingDelimiter)) {
            const key = RemoteView.groupKeyText(part);
            node = node?.Groups?.find(x => RemoteView.groupKeyText(x.Key) === key);
            if (!node)
                return null;
        }

        return node;
    }

    private hasServerTotal(server: Record<string, Record<string, any>>, agg: IAggregator): boolean {
        const key = (agg.constructor as any).aggregateKey as string;
        const field = (agg as any).field as string;
        return !!key && !!field && !!server[key] && field in server[key];
    }

    /**
     * Gets what to ask the server to calculate for the aggregators of the summary options, which are the ones it can calculate.
     */
    /**
     * Gets the sort of a request, which has the fields the rows are grouped by first, as the groups are made from the rows of the
     * page, so the rows of a group follow each other, and so are on the same page unless there are more of them than a page. A field
     * that is also sorted keeps its direction. It only counts for the groupings that are by a field, from the outermost,
     * and when the view doesn't sort the rows itself.
     */
    private getRequestSort(): string[] {
        return RemoteView.getRequestSort(this.sortBy, this.groupingInfos, this.localSort);
    }

    /**
     * Gets the sort of a request, which has the fields the rows are grouped by first, so the rows of a group follow each other.
     * A field that is also sorted keeps its direction. It only counts for the groupings that are by a field, from the outermost.
     * @param sortBy - The sort expressions of the view.
     * @param groupingInfos - The groupings of the view.
     * @param localSort - Whether the view sorts the rows itself, so the sort is not changed.
     */
    static getRequestSort(sortBy: string | string[], groupingInfos: GroupInfo<any>[], localSort?: boolean): string[] {
        const sort = !sortBy ? [] : typeof sortBy === "string" ? [sortBy] : [...sortBy];
        if (localSort)
            return sort;

        const fields: string[] = [];
        for (const gi of groupingInfos ?? []) {
            if (!gi || gi.getterIsAFn || typeof gi.getter !== "string" || !gi.getter)
                break;

            fields.push(gi.getter);
        }

        const prefix: string[] = [];
        for (const field of fields) {
            const lower = field.toLowerCase();
            const index = sort.findIndex(x => x != null && (x.toLowerCase() === lower || x.toLowerCase() === lower + " desc"));
            if (index < 0)
                prefix.push(field);
            else
                prefix.push(sort.splice(index, 1)[0]);
        }

        return [...prefix, ...sort];
    }

    private getServerRequest(): { aggregates: AggregateBy[], groupBy: GroupBy[] } {
        const aggregates = this.getAggregatesToRequest();
        // the groups are only of use for what is calculated for them
        const groupBy = aggregates.length ? RemoteView.getGroupByToRequest(this.groupingInfos, this.sortBy) : [];
        return { aggregates, groupBy };
    }

    /**
     * Gets the groups to ask the server for the groupings of a view, which can only be by the fields, so there are none when
     * one of the groupings is by a function.
     * @param groupingInfos - The groupings of the view.
     * @param sortBy - The sort expressions of the view, which the groups of a field that is sorted descending are in the order of.
     */
    static getGroupByToRequest(groupingInfos: GroupInfo<any>[], sortBy: string | string[]): GroupBy[] {
        const fields = (groupingInfos ?? []).map(x => x.getterIsAFn || typeof x.getter !== "string" ? null : x.getter);
        // in the order the rows are sorted by, so the groups the server leaves out, when there are too many, are the last ones
        const sort = (!sortBy ? [] : typeof sortBy === "string" ? [sortBy] : sortBy)
            .map(x => x?.toLowerCase());
        return fields.length && fields.every(x => !!x) ?
            fields.map(field => sort.includes(field.toLowerCase() + " desc") ?
                { Field: field, Descending: true } as GroupBy : { Field: field } as GroupBy) : [];
    }

    private getAggregatesToRequest(): AggregateBy[] {
        // the aggregators of the groups can be other than the ones of the totals
        return RemoteView.getAggregatesToRequest(
            [...(this.grandAggregators ?? []), ...this.groupingInfos.flatMap(x => x.aggregators ?? [])]);
    }

    /**
     * Gets what to ask the server to calculate for some aggregators, which are the ones it can calculate.
     * @param aggregators - The aggregators of the totals and the groups.
     */
    static getAggregatesToRequest(aggregators: IAggregator[]): AggregateBy[] {
        const types: Record<string, AggregateType> = {
            sum: AggregateType.Sum,
            avg: AggregateType.Avg,
            min: AggregateType.Min,
            max: AggregateType.Max
        };

        const aggregates: AggregateBy[] = [];
        for (const agg of aggregators ?? []) {
            const type = types[(agg.constructor as any).aggregateKey as string];
            const field = (agg as any).field as string;
            if (type === undefined || !field ||
                aggregates.some(x => x.Field === field && x.Type === type))
                continue;

            aggregates.push({ Field: field, Type: type });
        }

        return aggregates;
    }

    /**
     * Returns the group item metadata provider the view creates when it doesn't have one, with
     * the options of the view applied. Options that are not set are not passed, so the defaults
     * of the provider, which can be changed via `GroupItemMetadataProvider.defaults`, still apply.
     * @returns A new group item metadata provider.
     */
    protected createGroupItemMetadataProvider(): GroupItemMetadataProvider {
        return new GroupItemMetadataProvider(this.indentDataRows == null ? undefined : {
            indentDataRows: this.indentDataRows
        });
    }

    /**
     * Sets the grouping configuration for the view.
     * @param groupingInfo - Grouping information or array of grouping information.
     */
    public setGrouping(groupingInfo: GroupInfo<TItem> | GroupInfo<TItem>[]): void {
        if (!this.groupItemMetadataProvider) {
            this.groupItemMetadataProvider = this.createGroupItemMetadataProvider();
        }

        this.groups = [];
        this.toggledGroupsByLevel = [];
        this.groupingInfos = RemoteView.normalizeGroupingInfos(groupingInfo,
            this.displayTotalsRow == null ? null : { displayTotalsRow: this.displayTotalsRow });

        for (let i = 0; i < this.groupingInfos.length; i++)
            this.toggledGroupsByLevel[i] = {};

        this.refresh();
        this.syncServerAggregates();
    }

    /**
     * Gets the groupings of a view from what it is given, with the defaults of a grouping. The groupings in an array
     * are replaced with their copies that have the defaults, and the array itself is returned.
     * @param groupingInfo - Grouping information or array of grouping information.
     * @param defaults - Defaults that replace those of `groupingInfoDefaults` for this view, e.g. the
     * `displayTotalsRow` of its options. A value a grouping sets itself still wins.
     */
    static normalizeGroupingInfos<TItem = any>(groupingInfo: GroupInfo<TItem> | GroupInfo<TItem>[],
        defaults?: Partial<GroupInfo<TItem>>): GroupInfo<TItem>[] {
        groupingInfo = groupingInfo || [];
        const infos = (groupingInfo instanceof Array) ? groupingInfo : [groupingInfo];
        const groupDefaults = defaults ? Object.assign({}, RemoteView.groupingInfoDefaults, defaults) :
            RemoteView.groupingInfoDefaults;
        for (let i = 0; i < infos.length; i++) {
            const gi = infos[i] = Object.assign({}, groupDefaults, infos[i]);
            gi.getterIsAFn ??= typeof gi.getter == "function";
        }
        return infos;
    }

    /**
     * Gets an item by its index in the items array.
     * @param i - The index of the item.
     * @returns The item at the specified index.
     */
    public getItemByIdx(i: number): any {
        return this.items[i];
    }

    /**
     * Gets the index of an item by its ID.
     * @param id - The ID of the item.
     * @returns The index of the item, or undefined if not found.
     */
    public getIdxById(id: any): number {
        return this.idxById[id];
    }

    private ensureRowsByIdCache(): void {
        if (!this.rowsById) {
            this.rowsById = Object.create(null);
            for (let i = 0, l = this.rows.length; i < l; i++) {
                if (!isCustomViewRow(this.rows[i]))
                    this.rowsById[(this.rows[i] as any)[this.idProperty]] = i;
            }
        }
    }

    /**
     * Gets the row index for an item.
     * @param item - The item to find.
     * @returns The row index of the item.
     */
    public getRowByItem(item: any): number {
        this.ensureRowsByIdCache();
        return this.rowsById[item[this.idProperty]];
    }

    /**
     * Gets the row index for an item by its ID.
     * @param id - The ID of the item.
     * @returns The row index of the item.
     */
    public getRowById(id: any): number {
        this.ensureRowsByIdCache();
        return this.rowsById[id];
    }

    /**
     * Gets an item by its ID.
     * @param id - The ID of the item.
     * @returns The item with the specified ID.
     */
    public getItemById(id: any): TItem {
        return this.items[this.idxById[id]];
    }

    /**
     * Maps an array of items to their corresponding row indices.
     * @param itemArray Array of items to map
     * @returns Array of row indices
     */
    public mapItemsToRows(itemArray: any[]) {
        const rows = [];
        this.ensureRowsByIdCache();
        for (let i = 0, l = itemArray.length; i < l; i++) {
            const row = this.rowsById[itemArray[i][this.idProperty]];
            if (row != null) {
                rows[rows.length] = row;
            }
        }
        return rows;
    }

    /**
     * Maps an array of IDs to their corresponding row indices.
     * @param idArray Array of item IDs to map
     * @returns Array of row indices
     */
    public mapIdsToRows(idArray: any[]) {
        const rows: any[] = [];
        this.ensureRowsByIdCache();
        for (let i = 0, l = idArray.length; i < l; i++) {
            const row = this.rowsById[idArray[i]];
            if (row != null) {
                rows[rows.length] = row;
            }
        }
        return rows;
    }

    /**
     * Maps an array of row indices to their corresponding item IDs.
     * @param rowArray Array of row indices to map
     * @returns Array of item IDs
     */
    public mapRowsToIds(rowArray: any[]) {
        const ids: any[] = [];
        for (let i = 0, l = rowArray.length; i < l; i++) {
            if (rowArray[i] < this.rows.length && !isCustomViewRow(this.rows[rowArray[i]])) {
                ids[ids.length] = (this.rows[rowArray[i]] as any)[this.idProperty];
            }
        }
        return ids;
    }

    /**
     * Updates an existing item in the view.
     * @param id - The ID of the item to update.
     * @param item - The new item data.
     */
    public updateItem(id: any, item: any) {
        if (this.idxById[id] === undefined) {
            throw new Error("Invalid id");
        }

        if (id !== item[this.idProperty]) {
            // make sure the new id is unique:
            const newId = item[this.idProperty];
            if (newId == null) {
                throw new Error("Cannot update item to associate with a null id");
            }
            if (this.idxById[newId] !== undefined) {
                throw new Error("Cannot update item to associate with a non-unique id");
            }
            this.idxById[newId] = this.idxById[id];
            delete this.idxById[id];

            if (this.updated && this.updated[id]) {
                delete this.updated[id];
            }

            id = newId;
        }
        this.items[this.idxById[id]] = item;

        if (!this.updated) {
            this.updated = {};
        }
        this.updated[id] = true;
        this.refresh();
    }

    /**
     * Inserts an item at the specified position.
     * @param insertBefore - The index to insert before.
     * @param item - The item to insert.
     */
    public insertItem(insertBefore: number, item: any) {
        this.items.splice(insertBefore, 0, item);
        this.updateIdxById(insertBefore);
        this.refresh();
    }

    /**
     * Adds an item to the end of the items array.
     * @param item - The item to add.
     */
    public addItem(item: any) {
        this.items.push(item);
        this.updateIdxById(this.items.length - 1);
        this.refresh();
    }

    /**
     * Deletes an item by its ID.
     * @param id - The ID of the item to delete.
     */
    public deleteItem(id: any) {
        const idx = this.idxById[id];
        if (idx === undefined) {
            throw "Invalid id";
        }
        delete this.idxById[id];
        this.items.splice(idx, 1);
        this.updateIdxById(idx);
        this.refresh();
    }

    /**
     * Adds an item in sorted order.
     * @param item - The item to add.
     */
    public sortedAddItem(item: any) {
        this.insertItem(this.sortedIndex(item), item);
    }

    /**
     * Updates an item while maintaining sorted order.
     * @param id - The ID of the item to update.
     * @param item - The new item data.
     */
    public sortedUpdateItem(id: any, item: any) {
        if (this.idxById[id] === undefined || id !== item[this.idProperty]) {
            throw new Error("Invalid or non-matching id " + this.idxById[id]);
        }
        const comparer = this.getSortComparer();
        const oldItem = this.getItemById(id);
        if (comparer(oldItem, item) !== 0) {
            // item affects sorting -> must use sorted add
            this.deleteItem(id);
            this.sortedAddItem(item);
        }
        else { // update does not affect sorting -> regular update works fine
            this.updateItem(id, item);
        }
    }

    private sortedIndex(searchItem: any) {
        let low = 0, high = this.items.length;
        const comparer = this.getSortComparer();
        // the rows are in the reverse order of the comparer in a descending sort
        const sign = this.sortAsc === false ? -1 : 1;
        while (low < high) {
            const mid = low + high >>> 1;
            if (comparer(this.items[mid], searchItem) * sign < 0) {
                low = mid + 1;
            }
            else {
                high = mid;
            }
        }
        return low;
    }

    /**
     * Gets all rows in the view (including group rows and totals rows).
     * @returns Array of all rows.
     */
    public getRows(): (TItem | Group<any> | GroupTotals<any>)[] {
        return this.rows;
    }

    /**
     * Gets the number of rows in the view.
     * @returns The row count.
     */
    public getLength() {
        return this.rows.length;
    }

    /**
     * Gets the item at the specified row index.
     * @param i - The row index.
     * @returns The item at the row.
     */
    public getItem(i: number): any {
        const item = this.rows[i];

        const group = item as Group;
        // if this is a group row, make sure the group is collapsed/expanded as needed
        // if this is a group row, make sure totals are calculated and update the title
        if (group && group.__group && group.totals && !group.totals.initialized) {
            const gi = this.groupingInfos[group.level];
            // the totals are on the row of the group when it has no totals row of its own
            if (gi.displayTotalsRow !== true) {
                this.calculateTotals(group.totals);
                group.formatValue = this.formatGroupValue;
            }
        }
        // if this is a totals row, make sure it's calculated
        else if (item && (item as IGroupTotals).__groupTotals && !(item as IGroupTotals).initialized) {
            this.calculateTotals(item);
        }

        return item;
    }

    /**
     * Gets the stripe (odd / even row style) of the specified row. Without grouping, rows are
     * striped by their index. While grouping, the data rows of each group are counted from the
     * group header, so the first row of every group is odd like the first row of the grid, and
     * group header and totals rows have no stripe.
     * @param row - The row index.
     * @returns `"odd"`, `"even"`, or null for a group header or totals row.
     */
    public getRowStripe(row: number): "odd" | "even" | null {
        return stripeName(stripeAt(this.rowStripes, row));
    }

    /**
     * Gets metadata for the specified row.
     * @param row - The row index.
     * @returns The item metadata, or null.
     */
    public getItemMetadata(row: number): ItemMetadata<TItem> {
        const item = this.rows[row];
        if (item === undefined) {
            return null;
        }

        // overrides for grouping rows
        if ((item as Group).__group) {
            return this.groupItemMetadataProvider.getGroupRowMetadata(item as Group);
        }

        // overrides for totals rows
        if ((item as IGroupTotals).__groupTotals) {
            return this.groupItemMetadataProvider.getTotalsRowMetadata(item);
        }

        // a row that a handler of onRecalcRows added has its own metadata
        if (isCustomViewRow(item)) {
            return item.getItemMetadata?.(row) ?? null;
        }

        const metadata = (this.itemMetadataCallback && this.itemMetadataCallback(item as TItem, row)) || null;

        // indentation of the data rows by their grouping level, e.g. data rows are at the leaf
        // level, so two levels of grouping indent them by two steps under the group rows
        if (this.groupingInfos.length && this.groupItemMetadataProvider) {
            return this.groupItemMetadataProvider.getDataRowMetadata(row, this.groupingInfos.length, metadata);
        }

        return metadata;
    }

    private expandCollapseAllGroups(level: number, collapse: boolean) {
        if (level == null) {
            for (let i = 0; i < this.groupingInfos.length; i++) {
                this.toggledGroupsByLevel[i] = {};
                this.groupingInfos[i].collapsed = collapse;

                if (collapse === true) {
                    this.onGroupCollapsed.notify({ level: i, groupingKey: null, dataView: this }, null, this);
                } else {
                    this.onGroupExpanded.notify({ level: i, groupingKey: null, dataView: this }, null, this);
                }
            }
        } else {
            this.toggledGroupsByLevel[level] = {};
            this.groupingInfos[level].collapsed = collapse;

            if (collapse === true) {
                this.onGroupCollapsed.notify({ level: level, groupingKey: null, dataView: this }, null, this);
            } else {
                this.onGroupExpanded.notify({ level: level, groupingKey: null, dataView: this }, null, this);
            }
        }
        this.refresh();
    }

    /**
     * Collapses all groups at the specified level, or all levels if not specified.
     * @param level - Optional level to collapse.
     */
    public collapseAllGroups(level?: number) {
        this.expandCollapseAllGroups(level, true);
    }

    /**
     * Expands all groups at the specified level, or all levels if not specified.
     * @param level - Optional level to expand.
     */
    public expandAllGroups(level?: number) {
        this.expandCollapseAllGroups(level, false);
    }

    private resolveLevelAndGroupingKey(args: any) {
        return RemoteView.resolveLevelAndGroupingKey(args);
    }

    /**
     * Gets the level and the grouping key of a group from the arguments of collapseGroup and expandGroup, which are either
     * its grouping key, or the values of the groups from the outermost one.
     * @param args - The arguments.
     */
    static resolveLevelAndGroupingKey(args: any[]): { level: number, groupingKey: string } {
        const arg0 = args[0];
        if (args.length === 1 && arg0.indexOf(groupingDelimiter) !== -1) {
            return { level: arg0.split(groupingDelimiter).length - 1, groupingKey: arg0 };
        } else {
            return { level: args.length - 1, groupingKey: args.join(groupingDelimiter) };
        }
    }

    private expandCollapseGroup(args: any, collapse: any) {
        const opts = this.resolveLevelAndGroupingKey(args);
        this.toggledGroupsByLevel[opts.level][opts.groupingKey] = !this.groupingInfos[opts.level].collapsed !== !collapse;
        if (collapse)
            this.onGroupCollapsed.notify({ level: opts.level, groupingKey: opts.groupingKey, dataView: this }, null, this);
        else
            this.onGroupExpanded.notify({ level: opts.level, groupingKey: opts.groupingKey, dataView: this }, null, this);

        this.refresh();
    }

    /**
     * Collapses a specific group.
     * @param constArgs - Grouping key or values denoting the group path.
     */
    public collapseGroup(constArgs: any[]) {
        const args = Array.prototype.slice.call(arguments);
        this.expandCollapseGroup(args, true);
    }

    /**
     * Expands a specific group.
     * @param constArgs - Grouping key or values denoting the group path.
     */
    public expandGroup(constArgs: any[]) {
        const args = Array.prototype.slice.call(arguments);
        this.expandCollapseGroup(args, false);
    }

    /**
     * Gets the current groups.
     * @returns Array of groups.
     */
    public getGroups() {
        return this.groups;
    }

    private getOrCreateGroup(groupsByVal: Record<any, Group<TItem>>, val: any, level: number, parentGroup: any, groups: Group<TItem>[]) {
        let group = groupsByVal[val];

        if (!group) {
            group = new Group<TItem>();
            group.value = val;
            group.level = level;
            group.groupingKey = (parentGroup ? parentGroup.groupingKey + groupingDelimiter : '') + val;
            groups[groups.length] = group;
            groupsByVal[val] = group;
        }

        return group;
    }

    private extractGroups(items: TItem[], parentGroup?: Group<TItem>): Group<TItem>[] {
        let group: Group<TItem>;
        let val: any;
        const groups: Group<TItem>[] = [];
        const groupsByVal: Record<any, Group<TItem>> = Object.create(null);
        let item: TItem;
        const level = parentGroup ? parentGroup.level + 1 : 0;
        const groupingInfo = this.groupingInfos[level];

        for (let i1 = 0, l: number = groupingInfo.predefinedValues.length; i1 < l; i1++) {
            val = groupingInfo.predefinedValues[i1];
            group = this.getOrCreateGroup(groupsByVal, val, level, parentGroup, groups);
        }

        for (let i2 = 0, l = items.length; i2 < l; i2++) {
            item = items[i2];
            val = groupingInfo.getterIsAFn ? (groupingInfo.getter as any)(item) : (item as any)[groupingInfo.getter as string];
            group = this.getOrCreateGroup(groupsByVal, val, level, parentGroup, groups);

            group.rows[group.count++] = item;
        }

        if (level < this.groupingInfos.length - 1) {
            for (let i3 = 0; i3 < groups.length; i3++) {
                group = groups[i3];
                group.groups = this.extractGroups(group.rows, group);
            }
        }

        if (groups.length) {
            this.addTotals(groups, level);
        }

        const comparer = groupingInfo.comparer;
        const descending = comparer === compareGroups && !groupingInfo.getterIsAFn && this.isSortedDescending(groupingInfo.getter as string);
        groups.sort(descending ? (a, b) => comparer(b, a) : comparer);

        return groups;
    }

    private isSortedDescending(field: string): boolean {
        const search = String(field).toLowerCase() + " desc";
        return (this.sortBy ?? []).some(x => x?.toLowerCase() === search);
    }

    private calculateTotals(totals: IGroupTotals<TItem>) {
        const group = totals.group;
        const gi = this.groupingInfos[group.level];
        const isLeafLevel = group.level === this.groupingInfos.length - 1;
        const aggregators = (gi.aggregators ?? this.grandAggregators ?? []);
        let agg: IAggregator, idx = aggregators.length;

        if (!isLeafLevel && gi.aggregateChildGroups) {
            // make sure all the subgroups are calculated
            let i = group.groups.length;
            while (i--) {
                // a level without aggregators has no totals
                if (group.groups[i].totals && !group.groups[i].totals.initialized) {
                    this.calculateTotals(group.groups[i].totals);
                }
            }
        }

        // what the server calculated is of all the rows of the group, and not only of the ones on this page
        const server = this.getServerGroupTotals(group);
        if (server) {
            for (const [key, byField] of Object.entries(server)) {
                if (isPollutingKey(key))
                    continue;
                (totals as any)[key] = { ...((totals as any)[key] ?? {}), ...byField };
            }
        }

        while (idx--) {
            agg = aggregators[idx];
            if (server && this.hasServerTotal(server, agg))
                continue;

            agg.init();
            const items = !isLeafLevel && gi.aggregateChildGroups ? group.groups : group.rows;
            for (const item of items) {
                agg.accumulate(item);
            }
            agg.storeResult(totals);
        }
        totals.initialized = true;
    }

    private addGroupTotals(group: Group<TItem>) {
        const gi = this.groupingInfos[group.level];
        const totals = new GroupTotals<TItem>();
        totals.group = group;
        group.totals = totals;
        if (!gi.lazyTotalsCalculation) {
            this.calculateTotals(totals);
        }
    }

    private addTotals(groups: Group<TItem>[], level?: number) {
        level = level || 0;
        const gi = this.groupingInfos[level];
        const aggregators = (gi?.aggregators ?? this.grandAggregators ?? []);
        const groupCollapsed = !!gi?.collapsed;
        const toggledGroups = this.toggledGroupsByLevel[level];
        let idx = groups.length, g: Group<TItem>;
        while (idx--) {
            g = groups[idx];

            // the number of the rows of the group, and not only of the ones on this page, which even a collapsed group shows
            const serverGroup = this.getServerGroup(g);
            if (serverGroup?.Count != null)
                g.count = serverGroup.Count;

            if (g.collapsed && !gi?.aggregateCollapsed) {
                continue;
            }

            // Do a depth-first aggregation so that parent group aggregators can access subgroup totals.
            if (g.groups) {
                this.addTotals(g.groups, level + 1);
            }

            if (aggregators.length && (
                gi.aggregateEmpty || g.rows.length || (g.groups && g.groups.length))) {
                this.addGroupTotals(g);
            }

            g.collapsed = groupCollapsed !== !!toggledGroups[g.groupingKey];
            g.formatValue = this.formatGroupValue;
        }
    }

    private flattenGroupedRows(groups: Group<TItem>[], level?: number) {
        level = level || 0;
        const gi = this.groupingInfos[level];
        const groupedRows: any[] = [];
        let rows: any[], gl = 0, g: Group<TItem>;
        for (let i = 0, l = groups.length; i < l; i++) {
            g = groups[i];
            groupedRows[gl++] = g;

            if (!g.collapsed) {
                rows = g.groups ? this.flattenGroupedRows(g.groups, level + 1) : g.rows;
                for (let j = 0, jj = rows.length; j < jj; j++) {
                    groupedRows[gl++] = rows[j];
                }
            }

            if (g.totals && gi.displayTotalsRow === true && (!g.collapsed || gi.aggregateCollapsed)) {
                groupedRows[gl++] = g.totals;
            }
        }
        return groupedRows;
    }

    private batchFilter(items: TItem[]) {
        const retval: TItem[] = [];
        let idx = 0;

        for (let i = 0, ii = items.length; i < ii; i++) {
            if (this.filter(items[i], this)) {
                retval[idx++] = items[i];
            }
        }

        return retval;
    }

    private batchFilterWithCaching(items: TItem[], cache: any) {
        const retval: TItem[] = [];
        let idx = 0, item: TItem;

        for (let i = 0, ii = items.length; i < ii; i++) {
            item = items[i];
            if (cache[i]) {
                retval[idx++] = item;
            } else if (this.filter(item, this)) {
                retval[idx++] = item;
                cache[i] = true;
            }
        }

        return retval;
    }

    private getFilteredAndPagedItems(items: TItem[]) {
        if (this.filter) {
            if (this.refreshHints?.isFilterNarrowing) {
                this.filteredItems = this.batchFilter(this.filteredItems);
            } else if (this.refreshHints?.isFilterExpanding) {
                this.filteredItems = this.batchFilterWithCaching(items, this.filterCache);
            } else if (!this.refreshHints?.isFilterUnchanged) {
                this.filteredItems = this.batchFilter(items);
            }
        } else {
            // special case:  if not filtering and not paging, the resulting
            // rows collection needs to be a copy so that changes due to sort
            // can be caught
            this.filteredItems = items.concat();
        }

        // get the current page
        return { totalRows: this.filteredItems.length, rows: this.filteredItems };
    }

    private getRowDiffs(rows: (TItem | Group | GroupTotals)[], newRows: (TItem | Group | GroupTotals)[],
        stripes?: Uint8Array, newStripes?: Uint8Array): number[] {
        let item: TItem | Group | GroupTotals, r: TItem | Group | GroupTotals, eitherIsNonData: boolean, diff: number[] = [];
        let from = 0, to = newRows.length;

        if (this.refreshHints?.ignoreDiffsBefore) {
            from = Math.max(0,
                Math.min(newRows.length, this.refreshHints.ignoreDiffsBefore));
        }

        if (this.refreshHints?.ignoreDiffsAfter) {
            to = Math.min(newRows.length,
                Math.max(0, this.refreshHints.ignoreDiffsAfter));
        }

        for (let i = from, rl = rows.length; i < to; i++) {
            if (i >= rl) {
                diff[diff.length] = i;
            } else {
                item = newRows[i];
                r = rows[i];

                if ((this.groupingInfos.length && (eitherIsNonData = (item as NonDataRow).__nonDataRow || (r as NonDataRow).__nonDataRow) &&
                    (item as Group).__group !== (r as Group).__group ||
                    (item as Group).__group && !(item as Group).equals(r as Group))
                    || (eitherIsNonData &&
                        // no good way to compare totals since they are arbitrary DTOs
                        // deep object comparison is pretty expensive
                        // always considering them 'dirty' seems easier for the time being
                        ((item as GroupTotals).__groupTotals || (r as GroupTotals).__groupTotals))
                    // custom rows have no id, so they are the same only when they are the same object
                    || ((isCustomViewRow(item) || isCustomViewRow(r)) && item !== r)
                    || (item as any)[this.idProperty] != (r as any)[this.idProperty]
                    || (this.updated && this.updated[(item as any)[this.idProperty]])
                    // a row keeps its item but changes its stripe when rows before it move between groups
                    || stripeAt(stripes, i) !== stripeAt(newStripes, i)
                ) {
                    diff[diff.length] = i;
                }
            }
        }
        return diff;
    }

    private recalc(items: TItem[]): number[] {
        this.rowsById = null;

        if (this.refreshHints?.isFilterNarrowing != this.prevRefreshHints?.isFilterNarrowing ||
            this.refreshHints?.isFilterExpanding != this.prevRefreshHints?.isFilterExpanding) {
            this.filterCache = [];
        }

        const filteredItems = this.getFilteredAndPagedItems(items);
        this.totalRows = filteredItems.totalRows;
        let newRows = filteredItems.rows;

        this.grandTotals = {};

        this.groups = [];
        if (this.groupingInfos.length) {
            this.groups = this.extractGroups(newRows);
            if (this.groups.length) {
                newRows = this.flattenGroupedRows(this.groups);
            }
        }

        let oldRows = this.rows || [];
        const e = { dataView: this, oldRows: oldRows, newRows: newRows };
        this.onRecalcRows.notify(e, null, this);
        oldRows = e.oldRows || oldRows;
        newRows = e.newRows || newRows;

        // rows that a handler added are not striped, and the others keep the stripes they would have without them
        const newStripes = this.groupingInfos.length || newRows.some(isCustomViewRow) ? getGroupedRowStripes(newRows) : null;
        const diff = this.getRowDiffs(oldRows, newRows, this.rowStripes, newStripes);

        this.rows = newRows;
        this.rowStripes = newStripes;

        return diff;
    }

    /**
     * Refreshes the view by recalculating rows and notifying changes.
     */
    public refresh() {
        if (this.suspend) {
            return;
        }

        const countBefore = this.rows.length;
        const totalRowsBefore = this.totalRows;

        const diff = this.recalc(this.items); // pass as direct refs to avoid closure perf hit

        this.updated = null;
        this.prevRefreshHints = this.refreshHints;
        this.refreshHints = {};

        if (totalRowsBefore !== this.totalRows) {
            this.onPagingInfoChanged.notify({ pagingInfo: this.getPagingInfo(), dataView: this }, null, this);
        }
        if (countBefore !== this.rows.length) {
            this.onRowCountChanged.notify({ previous: countBefore, current: this.rows.length, dataView: this }, null, this);
        }
        if (diff.length > 0) {
            this.onRowsChanged.notify({ rows: diff, dataView: this }, null, this);
        }
        if (countBefore !== this.rows.length || diff.length > 0) {
            this.onRowsOrCountChanged.notify({
                rowsDiff: diff,
                previousRowCount: countBefore,
                currentRowCount: this.rows.length,
                rowCountChanged: countBefore !== this.rows.length,
                rowsChanged: diff.length > 0,
                dataView: this
            }, null, this);
        }
    }

    /***
     * Wires the grid and the DataView together to keep row selection tied to item ids.
     * This is useful since, without it, the grid only knows about rows, so if the items
     * move around, the same rows stay selected instead of the selection moving along
     * with the items.
     *
     * NOTE:  This doesn't work with cell selection model.
     *
     * @param sleekGrid The grid to sync selection with.
     * @param preserveHidden Whether to keep selected items that go out of the
     *     view due to them getting filtered out.
     * @param preserveHiddenOnSelectionChange Whether to keep selected items
     *     that are currently out of the view (see preserveHidden) as selected when selection
     *     changes.
     * @return An event that notifies when an internal list of selected row ids
     *     changes.  This is useful since, in combination with the above two options, it allows
     *     access to the full list selected row ids, and not just the ones visible to the grid.
     */
    public syncGridSelection(sleekGrid: ISleekGrid, preserveHidden?: boolean, preserveHiddenOnSelectionChange?: boolean): EventEmitter<any> {
        let inHandler: boolean;;
        let selectedRowIds = this.mapRowsToIds(sleekGrid.getSelectedRows());
        const onSelectedRowIdsChanged = new EventEmitter();

        const self = this;
        function setSelectedRowIds(this: void, rowIds: any[]) {
            if (selectedRowIds.join(",") == rowIds.join(",")) {
                return;
            }

            selectedRowIds = rowIds;

            onSelectedRowIdsChanged.notify({
                "grid": sleekGrid,
                "ids": selectedRowIds,
                "dataView": this
            }, null, self);
        }

        function update(this: void) {
            if (selectedRowIds.length > 0) {
                inHandler = true;
                const selectedRows = self.mapIdsToRows(selectedRowIds);
                if (!preserveHidden) {
                    setSelectedRowIds(self.mapRowsToIds(selectedRows));
                }
                sleekGrid.setSelectedRows(selectedRows);
                inHandler = false;
            }
        }

        sleekGrid.onSelectedRowsChanged.subscribe(function (this: void) {
            if (inHandler) { return; }
            const newSelectedRowIds = self.mapRowsToIds(sleekGrid.getSelectedRows());
            if (!preserveHiddenOnSelectionChange || !sleekGrid.getOptions().multiSelect) {
                setSelectedRowIds(newSelectedRowIds);
            } else {
                // keep the ones that are hidden
                const existing = selectedRowIds.filter((id: any) => self.getRowById(id) === undefined);
                // add the newly selected ones
                setSelectedRowIds(existing.concat(newSelectedRowIds));
            }
        });

        this.onRowsChanged.subscribe(update);
        this.onRowCountChanged.subscribe(update);

        return onSelectedRowIdsChanged;
    }

    /**
     * Syncs cell CSS styles between the grid and the data view.
     * @param grid - The grid to sync with.
     * @param key - The CSS style key.
     */
    public syncGridCellCssStyles(grid: ISleekGrid, key: string) {
        let hashById: any;
        let inHandler: boolean;

        // since this method can be called after the cell styles have been set,
        // get the existing ones right away
        storeCellCssStyles(grid.getCellCssStyles(key));

        const self = this;

        function storeCellCssStyles(this: void, hash: any) {
            hashById = {};
            for (const row in hash) {
                const id: any = (self.rows[row as any] as any)[self.idProperty];
                hashById[id] = hash[row];
            }
        }

        function update(this: void) {
            if (hashById) {
                inHandler = true;
                self.ensureRowsByIdCache();
                const newHash: Record<number, any> = {};
                for (const id in hashById) {
                    const row = self.rowsById[id];
                    if (row != undefined) {
                        newHash[row] = hashById[id];
                    }
                }
                grid.setCellCssStyles(key, newHash);
                inHandler = false;
            }
        }

        const subFunc = function (this: void, e: any, args: any) {
            if (inHandler) { return; }
            if (key != args.key) { return; }
            if (args.hash) {
                storeCellCssStyles(args.hash);
            }
            else {
                grid.onCellCssStylesChanged.unsubscribe(subFunc);
                self.onRowsOrCountChanged.unsubscribe(update);
            }
        };

        grid.onCellCssStylesChanged.subscribe(subFunc);
        this.onRowsOrCountChanged.subscribe(update);
    }

    /**
     * Adds data received from the server to the view.
     * @param data - The response data from the server.
     * @returns False if the data could not be added.
     */
    public addData(data: any) {

        // the view was destroyed, e.g. with its grid, so what it asked for before is not used
        if (this.destroyed)
            return false;

        this.errorMessage = null;
        this.loading && typeof this.loading !== "boolean" && this.loading.abort();
        this.loading = false;

        // after the request that is loading is done with, as processing may ask for another one, e.g. when the columns
        // of a grid are known from this data, so they have summaries to ask the server for, which must not be aborted
        if (this.onProcessData && data)
            data = this.onProcessData(data, this) || data;

        if (!data) {
            this.errorMessage = this.errormsg ?? PagerTexts.DefaultLoadError;
            this.onPagingInfoChanged.notify({
                dataView: this,
                pagingInfo: this.getPagingInfo()
            });
            return false;
        }

        data.TotalCount = data.TotalCount || 0;
        data.Entities = data.Entities || [];

        if (!this.totalsKept)
            this.serverTotals = this.sent?.aggregates.length ? (data.Aggregates ?? null) : null;

        if (this.applyResponse(data) === false)
            return false;

        this.onPagingInfoChanged.notify({ pagingInfo: this.getPagingInfo(), dataView: this });
    }

    /**
     * Sets the paging state and the items of the view from a response, which replace the ones it has. A view that loads its
     * rows in another way, e.g. by appending them, can override it.
     * @param data - The response, whose TotalCount and Entities are never null.
     * @returns False if the rows of the response are not used, e.g. when another request is made instead.
     */
    protected applyResponse(data: ListResponse<TItem>): boolean | void {
        // the server may apply a different page size than requested (e.g. a maximum
        // page size limit or a default page size), so track it separately and use it
        // for paging calculations and the pager UI, while keeping rowsPerPage as requested
        this.actualRowsPerPage = data.Take != null ? data.Take : this.rowsPerPage;

        // the page is also set on the response, as it was before
        const paged = data as ListResponse<TItem> & { Page?: number };
        if (!data.Skip || (!this.rowsPerPage && !data.Take))
            paged.Page = 1;
        else
            paged.Page = Math.ceil(data.Skip / (data.Take || this.rowsPerPage)) + 1;

        // a page after the last one, e.g. when its only row was deleted, or the pages got longer
        if (!this.indeterminatePaging && !data.Entities.length && paged.Page > 1) {
            const lastPage = Math.max(1, Math.ceil(data.TotalCount / (data.Take || this.rowsPerPage)));
            if (lastPage < paged.Page) {
                this.seekToPage = lastPage;
                if (data.TotalCount > 0) {
                    this.populate();
                    return false;
                }
                paged.Page = lastPage;
            }
        }

        this.page = paged.Page;
        this.totalCount = data.TotalCount;

        if (this.indeterminatePaging) {
            const take = data.Take || this.rowsPerPage;
            // a server that doesn't support it doesn't tell, so a full page is taken to have more after it
            this.more = data.More ?? (take > 0 && data.Entities.length >= take);

            // a page after the last one, e.g. when the rows were deleted, so the last one that has rows is shown
            if (!data.Entities.length && paged.Page > 1 && !this.more) {
                this.seekToPage = paged.Page - 1;
                this.populate();
                return false;
            }

            // what is known of the count, to tell that there are more pages
            this.totalCount = (data.Skip ?? 0) + data.Entities.length + (this.more ? 1 : 0);
        }

        this.setItems(data.Entities);
    }

    /**
     * Sets the rows to skip and take of a request, which are the ones of the page to seek to. It is called after
     * onSubmit, so the params are the ones of the request. A view that loads its rows in another way can override it.
     * @param request - The request to set the Skip and Take of.
     */
    protected setRequestPaging(request: ListRequest): void {
        const rowsPerPage = this.actualRowsPerPage > 0 ? this.actualRowsPerPage : this.rowsPerPage;
        const skip = (this.seekToPage - 1) * rowsPerPage;
        if (skip)
            request.Skip = skip;
        if (this.rowsPerPage)
            request.Take = this.rowsPerPage;
    }

    /**
     * Whether the request that is being made keeps the server totals of the previous one instead of asking for them again,
     * which is for a view whose request matches the same rows, e.g. one that loads the rows after the ones it has. It is
     * called after {@link setRequestPaging}, and only when the previous request asked for them.
     */
    protected keepServerTotals(): boolean {
        return false;
    }

    /**
     * Loads data from the server using the configured URL and parameters.
     * @returns False if the operation was cancelled or no URL is configured.
     */
    public populate() {
        if (this.destroyed)
            return false;

        if (this.populateLocks > 0) {
            this.populateCalls++;
            return;
        }

        this.populateCalls = 0;

        this.loading && typeof this.loading !== "boolean" && this.loading.abort();

        if (this.onSubmit) {
            const gh = this.onSubmit(this);
            if (gh === false)
                return false;
        }

        this.onDataLoading.notify({ dataView: this });

        if (!this.url)
            return false;

        // set loading event

        if (!this.seekToPage)
            this.seekToPage = 1;

        let request: ListRequest = {};

        this.setRequestPaging(request);

        const sort = this.getRequestSort();
        this.sentSort = JSON.stringify(sort);
        if (sort.length)
            request.Sort = sort;

        if (this.params) {
            request = Object.assign(request, this.params);
        }

        this.totalsKept = this.serverAggregates && this.sent !== null && !request.Aggregates && this.keepServerTotals();
        if (!this.totalsKept)
            this.sent = null;

        if (!this.totalsKept && this.serverAggregates && !request.Aggregates) {
            this.sent = this.getServerRequest();
            if (this.sent.aggregates.length)
                request.Aggregates = this.sent.aggregates;

            if (this.sent.groupBy.length && !request.GroupBy)
                request.GroupBy = this.sent.groupBy;
        }

        if (this.indeterminatePaging && request.Take) {
            request.IncludeMore ??= true;
            request.ExcludeTotalCount ??= true;
        }

        // paged requests need the total count, so declare it explicitly instead of
        // relying on the server default (RequestHandlerSettings.ExcludeTotalCountByDefault)
        if (!("ExcludeTotalCount" in request) && request.Take && !request.IncludeMore)
            request.ExcludeTotalCount = false;

        const controller = new AbortController();

        const self = this;
        let answered = false;
        const serviceOptions: ServiceOptions<ListResponse<TItem>> = {
            allowRedirect: false,
            cache: "no-store",
            method: this.method,
            headers: {
                "Content-Type": this.contentType,
                "Accept": (this.dataType == "json" || this.dataType == "application/json") ? "application/json" : this.dataType
            },
            request,
            url: this.url,
            signal: controller.signal,
            errorMode: 'notification',
            onSuccess: function (this: void, response: ServiceResponse) {
                answered = self.addData(response) !== false;
            },
            onCleanup: function (this: void) {
                if (self.destroyed)
                    return;
                // a request that a newer one took the place of has loaded nothing, and the newer one tells when it is done
                if (!answered && self.loading && self.loading !== true && self.loading !== controller)
                    return;
                // not the one of a request that was made while this one was processed
                if (self.loading === controller || self.loading === true)
                    self.loading = false;
                self.onPagingInfoChanged.notify({ pagingInfo: self.getPagingInfo(), dataView: self });
                self.onDataLoaded.notify({ dataView: self });
            }
        }

        if (this.onAjaxCall) {
            const ah = this.onAjaxCall(this, serviceOptions);
            if (ah === false) {
                this.loading = false;
                this.onPagingInfoChanged.notify({ pagingInfo: this.getPagingInfo(), dataView: this });
                return false;
            }
        }

        this.loading = controller;
        serviceCall(serviceOptions);
        this.onPagingInfoChanged.notify({ pagingInfo: this.getPagingInfo(), dataView: this });
    }

    /**
     * Stops the view, which is what a grid does when it is destroyed: the rows it asked for that arrive after that are
     * ignored, and it notifies nothing, as what it notified may not be there anymore.
     */
    public destroy(): void {
        this.destroyed = true;
        this.loading && typeof this.loading !== "boolean" && this.loading.abort();
        this.loading = false;
    }

    /** Locks population to prevent automatic data loading. */
    public populateLock() {
        if (this.populateLocks == 0)
            this.populateCalls = 0;
        this.populateLocks++;
    }

    /** Unlocks population; executes pending populate calls if any. */
    public populateUnlock(skipPending?: boolean) {
        if (this.populateLocks > 0) {
            this.populateLocks--;
            if (this.populateLocks == 0 && this.populateCalls > 0 && !skipPending)
                this.populate();
        }
    }

    /**
     * Gets the group item metadata provider.
     * @returns The metadata provider.
     */
    public getGroupItemMetadataProvider() {
        return this.groupItemMetadataProvider;
    }

    /**
     * Sets the group item metadata provider.
     * @param value - The metadata provider to set.
     */
    public setGroupItemMetadataProvider(value: GroupItemMetadataProvider) {
        this.groupItemMetadataProvider = value;
    }

    /**
     * Gets the callback for retrieving item metadata.
     * @returns The item metadata callback.
     */
    public getItemMetadataCallback(): (item: TItem, row: number) => ItemMetadata<TItem> | undefined {
        return this.itemMetadataCallback;
    }

    /**
     * Sets the callback for retrieving item metadata.
     * @param value - The item metadata callback.
     */
    public setItemMetadataCallback(value: (item: TItem, row: number) => ItemMetadata<TItem>) {
        this.itemMetadataCallback = value;
    }

    /**
     * @deprecated Gets the ID property name, for compatibility.
     * @returns The ID property name.
     */
    get idField(): string {
        return this.idProperty;
    }

    private formatGroupValue = (ctx: FormatterContext<Group<TItem>>) => {
        // note that grid calls the format function provided via getGroupRowMetadata
        // so the ctx.item is always a Group and value of the group is in item.value, not ctx.value
        // as ctx.value is set by the grid to ctx.item["__groupdisplaycolumnfield__"],
        // so never use or rely on ctx.value here!        
        return RemoteView.formatGroupValue(this.groupingInfos, ctx);
    }

    /**
     * Formats the value of a group for its row, by the format of its grouping when it has one.
     * @param groupingInfos - The groupings of the view.
     * @param ctx - The formatter context, whose item is the group.
     */
    static formatGroupValue<TItem = any>(groupingInfos: GroupInfo<TItem>[], ctx: FormatterContext<Group<TItem>>) {
        if (!ctx.item || ctx.item.level == null) {
            return ctx.escape(ctx.item?.value);
        }

        const gi = groupingInfos[ctx.item.level];
        if (!gi) {
            return ctx.escape(ctx.item?.value);
        }

        if (!gi.format && (gi as any).formatter) {
            const formatter = (gi as any).formatter;
            gi.format = convertCompatFormatter((_1, _2, _3, _4, item) => formatter(item));
        }

        if (gi.format) {
            return gi.format(ctx);
        } else {
            return ctx.escape(ctx.item?.value);
        }
    }
}

/**
 * Options for configuring a RemoteView instance
 */
export interface RemoteViewOptions<TItem = any> {
    /** Automatically load data (call populate) on initialization */
    autoLoad?: boolean;
    /** HTTP content type for service requests */
    contentType?: string;
    /** Expected data type of the service response */
    dataType?: string;
    /** Error message to display when requests fail */
    errormsg?: string;
    /** Filter criteria or function to apply to the data */
    filter?: RemoteViewFilter<TItem>;
    /** Callback function to get metadata for individual items */
    getItemMetadata?: (item: TItem, row: number) => ItemMetadata<TItem>;
    /** Provider for group item metadata in grouped views */
    groupItemMetadataProvider?: GroupItemMetadataProvider;
    /**
     * Whether the first cell of the data rows inside a group is indented according to the grouping
     * level, so that the data rows of nested groups line up under their group rows, which is also
     * an option of `GroupItemMetadataProvider` (see `indentDataRows`). It is passed to the provider a
     * view creates for itself; when not set, the provider defaults are used, which is `true`. Data
     * rows are at the leaf level, so two levels of grouping indent them by two steps.
     */
    indentDataRows?: boolean;
    /** Name of the field containing unique item identifiers */
    idField?: string;
    /** Whether to perform sorting locally instead of server-side */
    localSort?: boolean;
    /** HTTP method to use for service requests */
    method?: string;
    /** Callback function invoked before AJAX calls are made */
    onAjaxCall?: RemoteViewAjaxCallback<TItem>;
    /** Callback function to process data received from the server */
    onProcessData?: RemoteViewProcessCallback<TItem>;
    /** Callback function invoked before submitting service requests */
    onSubmit?: CancellableViewCallback<TItem>;
    /** Additional parameters to include in service requests */
    params?: Record<string, object>;
    /** Number of rows to display per page (0 for no paging) */
    rowsPerPage?: number;
    /**
     * Whether to ask the server for the aggregates of the summary options, calculated from all the rows the request
     * matches and not only from the current page, which only a server that supports them returns. Default is false.
     */
    serverAggregates?: boolean;
    /**
     * Where the totals of a group, e.g. the aggregates of the summary columns, are shown by default:
     * on a row of their own (`true`), on the row of the group itself (`"groupheader"`), or not at all
     * (`false`). It is the default of the grouping levels that don't set it, which a grid can override
     * in its `getViewOptions`, like the other options of the view. When it is not set, the
     * `groupingInfoDefaults` of `RemoteView` apply, which is `true`, i.e. a row of their own.
     */
    displayTotalsRow?: boolean | "groupheader";
    /**
     * Whether to page without the total number of the rows, by asking the server whether there are more rows after the page,
     * which is faster for large tables. Default is false.
     */
    indeterminatePaging?: boolean;
    /** Initial page number to seek to on first load */
    seekToPage?: number;
    /** Initial sort criteria for the data */
    sortBy?: string | string[];
    /** URL of the service endpoint for data requests */
    url?: string;
}

function isPollutingKey(key: string | null | undefined): boolean {
    return key === '__proto__' || key === 'constructor' || key === 'prototype';
}
