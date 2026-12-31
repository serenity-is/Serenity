import { bindThis } from "@serenity-is/domwise";
import { faIcon, Fluent, IconClassName, isArrayLike, isPromiseLike, SelectEditorTexts } from "../../base";
import { Select2, Select2Options, Select2QueryOptions, SelectAllOptions } from "./select2";

/** The combobox provider type. */
export type ComboboxType = "select2";
/** Result of a combobox formatter. */
export type ComboboxFormatResult = string | Element | DocumentFragment;

/**
 * A single item in a combobox.
 * @typeParam TSource - The source item type.
 */
export interface ComboboxItem<TSource = any> {
    /** Unique identifier of the combobox item. */
    id?: string;
    /** Display text. */
    text?: string;
    /** Icon class for the item. */
    icon?: IconClassName;
    /** The source item. */
    source?: TSource;
    /**
     * The local text key of the text of the item, which the editor localizes when it is told which field of an item
     * holds it, see `ComboboxCommonOptions.textKeyField`. An item whose text is not given has the text of its key.
     */
    textKey?: string;
    /**
     * The CSS class of the item, e.g. "text-danger", which the editors that show the class of an item add to it.
     */
    cssClass?: string;
    /** Whether the item is disabled. */
    disabled?: boolean;
    /** Whether the item only stands for a value that the source doesn't have, see `ComboboxOptions.keepUnlistedValues`. */
    unlisted?: boolean;
}

/**
 * Query passed to a combobox search callback.
 */
export interface ComboboxSearchQuery {
    /** The search term. */
    searchTerm?: string;
    /** List of ids to initialize the selection from. */
    idList?: string[];
    /** Number of items to skip. */
    skip?: number;
    /** Number of items to take. */
    take?: number;
    /** Whether to check for more results. */
    checkMore?: boolean;
    /** Whether this is an initial selection query. */
    initSelection?: boolean;
    /** Abort signal for cancelling the query. */
    signal?: AbortSignal;
}

/**
 * Result of a combobox search.
 * @typeParam TItem - The item type.
 */
export interface ComboboxSearchResult<TItem> {
    /** The matching items. */
    items: TItem[];
    /** Whether there are more results. */
    more: boolean;
}

/**
 * Options for the {@link Combobox}.
 * @typeParam TSource - The source item type.
 */
export interface ComboboxOptions<TSource = any> {
    /** Whether the selection can be cleared. */
    allowClear?: boolean;
    /** Callback that creates a search choice for arbitrary values. */
    createSearchChoice?: (s: string, results?: ComboboxItem<TSource>[]) => ComboboxItem<TSource>;
    /** The element to attach the combobox to. */
    element?: HTMLInputElement | HTMLSelectElement | Element[];
    /** Allow arbitrary values for items. */
    arbitraryValues?: boolean;
    /**
     * Whether a value that is set and is not found in the source is kept, and shown as it is with an exclamation icon, in
     * an `s-unlisted-value` element. Otherwise it is cleared.
     */
    keepUnlistedValues?: boolean;
    /** Formatter for the selected item. */
    formatSelection?: (item: ComboboxItem<TSource>) => ComboboxFormatResult;
    /** Formatter for result items. */
    formatResult?: (result: ComboboxItem<TSource>, container: HTMLElement, query: Select2QueryOptions) => ComboboxFormatResult;
    /** See `Select2Options.formatSelectAll`. */
    formatSelectAll?: (item: ComboboxItem<TSource>, container: HTMLElement, query: Select2QueryOptions) => ComboboxFormatResult;
    /** Minimum results required to show the search box. */
    minimumResultsForSearch?: number;
    /** Whether multiple items can be selected. */
    multiple?: boolean;
    /** Page size to use while loading or displaying results. */
    pageSize?: number;
    /** Placeholder text. */
    placeholder?: string;
    /** See `Select2Options.placeholderIcon`. */
    placeholderIcon?: IconClassName;
    /** Callback to get options specific to the combobox provider type. */
    providerOptions?: (type: ComboboxType, opt: ComboboxOptions) => any;
    /** Callback that performs the search. */
    search?: (query: ComboboxSearchQuery) => (PromiseLike<ComboboxSearchResult<ComboboxItem<TSource>>> | ComboboxSearchResult<ComboboxItem<TSource>>);
    /** Type delay for searching, default is 200. */
    typeDelay?: number;
    /** See `Select2Options.selectAll`. */
    selectAll?: boolean | SelectAllOptions;
    /** See `Select2Options.checkList`. */
    checkList?: boolean;
    /** See `Select2Options.selectionSummary`. */
    selectionSummary?: (items: ComboboxItem<TSource>[], container: HTMLElement) => void;
    /** CSS class(es) of the control that wraps the element. */
    containerCssClass?: string;
    /** CSS class(es) of the dropdown, which is appended to the body, not to the control. */
    dropdownCssClass?: string;
    /** See `Select2Options.dropdownAutoWidth`. */
    dropdownAutoWidth?: boolean;
    /** Callback that returns the CSS class(es) of a result. */
    formatResultCssClass?: (item: ComboboxItem<TSource>) => string;
}

/** The comboboxes of the elements. */
const comboboxes = new WeakMap<Element, Combobox>();

/**
 * Finds an item by its ID, whose case can differ, as it doesn't matter for some databases.
 * @param items - The items.
 * @param id - The ID.
 */
export function findComboboxItem<TItem extends { id?: any }>(items: TItem[], id: string): TItem {
    const key = (x: any) => String(x ?? "").trim().toLowerCase();
    return items?.find(x => x.id == id) ?? items?.find(x => key(x.id) === key(id));
}

/** Finds the item of an ID among several, which can differ only by case, so the item of another one of them is not its item. */
export function findComboboxItemOf<TItem extends { id?: any }>(items: TItem[], id: string, idList: string[]): TItem {
    const item = findComboboxItem(items, id);
    return item && item.id != id && idList.some(x => x == item.id) ? null : item;
}

function unlistedItem(id: string): ComboboxItem {
    return { id, text: id, unlisted: true };
}

/** The text of the value is an element of its own, so that a long one is cut before the icon, which stays visible. */
function unlistedValue(value: string): HTMLElement {
    const el = document.createElement("span");
    el.className = "s-unlisted-value";
    el.title = SelectEditorTexts.UnlistedValue + ": " + value;
    const text = el.appendChild(document.createElement("span"));
    text.textContent = value;
    el.appendChild(unlistedIcon());
    return el;
}

/** The icon that tells that a value is not in the list. */
export function unlistedIcon(): HTMLElement {
    const icon = document.createElement("i");
    icon.className = faIcon("exclamation-circle");
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", SelectEditorTexts.UnlistedValue);
    icon.title = SelectEditorTexts.UnlistedValue;
    return icon;
}

type SelectionLoad = {
    controller: AbortController;
    waiters: Array<{
        resolve: () => void;
        reject: (error: any) => void;
    }>;
}

/**
 * A combobox widget that provides searchable selection over a set of items.
 * @typeParam TItem - The item type.
 */
export class Combobox<TItem = any> {
    declare private el: HTMLInputElement | HTMLSelectElement;

    /** Default combobox options. */
    static defaults: ComboboxOptions = {
        pageSize: 100,
        typeDelay: 200
    }

    /**
     * Creates a combobox.
     * @param opt - Combobox options.
     */
    constructor(opt: ComboboxOptions);
    /**
     * Creates a combobox.
     * @param opt - Combobox options.
     * @param create - When false, only wraps an existing combobox without creating a new one.
     */
    constructor(opt: ComboboxOptions, create: boolean = true) {
        if (isArrayLike(opt?.element))
            this.el = opt.element[0] as HTMLInputElement;
        else if (typeof opt?.element !== "function")
            this.el = opt?.element;

        if (!create)
            return;

        opt = Object.assign({}, Combobox.defaults, opt);
        this.createSelect2(opt);
    }

    private _selectionLoad?: SelectionLoad;
    private _selectionLoadError?: { reason: unknown };
    declare private keepsUnlisted: boolean;

    /**
     * Returns the current state of the initial selection load.
     * "idle" means there is no pending or failed load. It does not guarantee
     * that an item is currently selected.
     */
    get selectionLoadState(): "idle" | "loading" | "error" {
        if (this._selectionLoad)
            return "loading";

        if (this._selectionLoadError)
            return "error";

        return "idle";
    }

    /**
     * Waits for the initial selection to load, if necessary.
     * @returns A promise that resolves when the selection is loaded or rejects
     * if loading fails or is aborted. It resolves immediately when there is no
     * pending load.
     */
    ensureSelectionLoaded(): Promise<void> {
        const load = this._selectionLoad;
        if (load) {
            return new Promise<void>((resolve, reject) => {
                load.waiters.push({ resolve, reject });
            });
        }

        if (this._selectionLoadError)
            return Promise.reject(this._selectionLoadError.reason);

        return Promise.resolve();
    }

    private resolveSelectionLoad(load: SelectionLoad) {
        if (this._selectionLoad === load) {
            this._selectionLoad = undefined;
            this._selectionLoadError = undefined;
        }

        load.waiters.splice(0).forEach(waiter => waiter.resolve());
    }

    private rejectSelectionLoad(load: SelectionLoad, error: any) {
        if (this._selectionLoad === load) {
            this._selectionLoad = undefined;
            this._selectionLoadError = { reason: error };
        }

        load.waiters.splice(0).forEach(waiter => waiter.reject(error));
    }

    private createSelect2(opt: ComboboxOptions) {
        let select2Opt: Select2Options = {
            element: this.el,
            multiple: opt.multiple,
            placeholder: opt.placeholder || null,
            placeholderIcon: opt.placeholderIcon,
            allowClear: opt.allowClear,
            createSearchChoicePosition: 'bottom'
        }

        select2Opt.query = (query: any) => {
            const pageSize = opt.pageSize;
            const searchQuery: ComboboxSearchQuery = {
                searchTerm: query.term?.trim() || null,
                skip: (query.page - 1) * pageSize,
                take: pageSize,
                checkMore: true
            }

            this.abortPendingQuery();

            const select2 = Select2.getInstance(this.el);

            function setActive(value: boolean) {
                select2?.search?.classList.toggle('select2-active', value);
                select2?.search?.parentElement?.classList.toggle('select2-active', value);
            }

            (this.el as any).typeTimeoutFn = () => {
                this.abortPendingQuery();
                setActive(true);
                const controller = (this.el as any).queryLoading = new AbortController();
                searchQuery.signal = controller.signal;

                const cleanup = () => {
                    // another search may have started after this one is aborted
                    if ((this.el as any).queryLoading !== controller)
                        return;
                    delete (this.el as any).queryLoading;
                    setActive(false);
                }

                const fail = () => {
                    cleanup();
                    !controller.signal.aborted && query.callback({ results: [], hasError: true });
                }

                try {
                    const then = (result: ComboboxSearchResult<ComboboxItem<TItem>>) => {
                        cleanup();
                        query.callback({
                            results: result.items,
                            more: result.more
                        });
                    }

                    const searchResult = opt.search(searchQuery);
                    if (isPromiseLike(searchResult)) {
                        searchResult.then(then, fail);
                    }
                    else {
                        cleanup();
                        searchResult && then(searchResult);
                    }
                }
                catch (e) {
                    fail();
                    throw e;
                }
            };

            (this.el as any).typeTimeout = setTimeout((this.el as any).typeTimeoutFn, !query.term ? 0 : opt.typeDelay);
        }

        select2Opt.initSelection = (element: ArrayLike<HTMLElement> | HTMLElement, callback: any) => {
            const el = isArrayLike(element) ? element[0] : element;
            this.abortInitSelection();

            const val = (el as any).value;
            if (val == null || val == '') {
                this._selectionLoadError = undefined;
                callback(null);
                return;
            }

            const isMultiple = opt.multiple;
            const idList = isMultiple ? (val as string).split(',') : [val as string];
            const searchQuery: ComboboxSearchQuery = {
                idList: idList,
                initSelection: true
            };

            const load: SelectionLoad = {
                controller: new AbortController(),
                waiters: []
            };
            this._selectionLoad = load;
            this._selectionLoadError = undefined;
            searchQuery.signal = load.controller.signal;

            const then = (result: ComboboxSearchResult<ComboboxItem<TItem>>) => {
                if (this._selectionLoad !== load)
                    return;

                try {
                    // the source may return others, e.g. a service that doesn't use the criteria
                    let item: ComboboxItem<TItem>;
                    if (isMultiple) {
                        if (opt.keepUnlistedValues)
                            result = { ...result, items: idList.map(id => findComboboxItemOf(result.items, id, idList) ?? unlistedItem(id)) };
                        // the user may have selected others while they were loading
                        if ((el as any).value !== val)
                            (this.el as any).select2?.mergeSelection(result.items);
                        else
                            callback(result.items);
                    }
                    else if (!(item = findComboboxItem(result.items, val))) {
                        if (opt.arbitraryValues) {
                            callback({
                                id: val,
                                text: val
                            });
                        }
                        else
                            callback(opt.keepUnlistedValues ? unlistedItem(val) : null);
                    }
                    else {
                        callback(item);
                    }
                }
                catch (error) {
                    this.rejectSelectionLoad(load, error);
                    throw error;
                }

                this.resolveSelectionLoad(load);
            }

            const fail = (error: any) => {
                if (this._selectionLoad === load)
                    this.rejectSelectionLoad(load, error);
            }

            try {
                const searchResult = opt.search(searchQuery);
                if (isPromiseLike(searchResult)) {
                    searchResult.then(then, fail);
                }
                else {
                    then(searchResult || { items: [], more: false });
                }
            }
            catch (error) {
                fail(error);
                throw error;
            }
        }

        if (opt.createSearchChoice)
            select2Opt.createSearchChoice = opt.createSearchChoice;

        if (opt.formatResult)
            select2Opt.formatResult = opt.formatResult;

        if (opt.formatSelectAll)
            select2Opt.formatSelectAll = opt.formatSelectAll;

        if (opt.formatResultCssClass)
            select2Opt.formatResultCssClass = opt.formatResultCssClass;

        if (opt.formatSelection)
            select2Opt.formatSelection = opt.formatSelection;

        this.keepsUnlisted = !!opt.keepUnlistedValues;
        if (opt.keepUnlistedValues) {
            const formatSelection = select2Opt.formatSelection ?? Select2.defaults.formatSelection;
            select2Opt.formatSelection = (item: ComboboxItem, ...rest) => {
                if (!item?.unlisted)
                    return formatSelection(item, ...rest);
                return unlistedValue(item.text);
            };
        }

        if (opt.minimumResultsForSearch != null)
            select2Opt.minimumResultsForSearch = opt.minimumResultsForSearch;

        if (opt.containerCssClass)
            select2Opt.containerCssClass = opt.containerCssClass;

        if (opt.dropdownCssClass)
            select2Opt.dropdownCssClass = opt.dropdownCssClass;

        if (opt.dropdownAutoWidth != null)
            select2Opt.dropdownAutoWidth = opt.dropdownAutoWidth;

        if (opt.selectAll)
            select2Opt.selectAll = opt.selectAll;

        if (opt.selectionSummary)
            select2Opt.selectionSummary = opt.selectionSummary;

        if (opt.checkList)
            select2Opt.checkList = opt.checkList;

        if (opt.providerOptions)
            select2Opt = Object.assign(select2Opt, opt.providerOptions("select2", opt));

        new Select2(select2Opt);
        comboboxes.set(this.el, this);

        const boundThis = bindThis(this);
        ["select2-selected", "selected", "select2-removed"].forEach(type =>
            Fluent.on(this.el, type + ".combobox", boundThis.handleSelected));

        Fluent.on(this.el, "execute-search", () => {
            if (!this.el || !(this.el as any).typeTimeout || !(this.el as any).typeTimeoutFn) {
                return;
            }
            (this.el as any).typeTimeoutFn();
            delete (this.el as any).typeTimeout;
            delete (this.el as any).typeTimeoutFn;
        });
    }

    /**
     * Aborts any pending search query.
     */
    abortPendingQuery() {
        if (!this.el)
            return;

        (this.el as any).queryLoading && (this.el as any).queryLoading?.abort?.();
        (this.el as any).queryLoading = false;
        if ((this.el as any).typeTimeout) {
            clearTimeout((this.el as any).typeTimeout);
            delete (this.el as any).typeTimeout;
            delete (this.el as any).typeTimeoutFn;
        }
    }

    private cancelSelectionLoad(load: SelectionLoad, error: any, rememberError: boolean) {
        if (this._selectionLoad === load) {
            this._selectionLoad = undefined;
            this._selectionLoadError = rememberError ? { reason: error } : undefined;
        }

        load.waiters.splice(0).forEach(waiter => waiter.reject(error));
        load.controller.abort();
    }

    /**
     * Aborts any pending initial selection query.
     */
    abortInitSelection() {
        const load = this._selectionLoad;
        if (!load)
            return;

        const error = new Error("Initial selection loading was aborted.");
        error.name = "AbortError";
        this.cancelSelectionLoad(load, error, true);
    }

    private handleSelected() {
        // the names of the others are still to be loaded for a multiple one
        if (!this._selectionLoad || !this.isMultiple)
            this.discardInitSelection();
    }

    private discardInitSelection() {
        this._selectionLoadError = undefined;

        const load = this._selectionLoad;
        if (!load)
            return;

        const error = new Error("Initial selection loading was superseded.");
        error.name = "AbortError";
        this.cancelSelectionLoad(load, error, false);
    }

    /**
     * Disposes the combobox and cleans up its resources.
     */
    dispose() {
        if (!this.el)
            return;
        this.abortInitSelection();
        this.abortPendingQuery();
        Select2.getInstance(this.el)?.destroy();
        comboboxes.delete(this.el);
        Fluent.off(this.el, ".combobox");
        Fluent.off(this.el, "execute-search");
    }

    /**
     * Returns the combobox container element.
     * @returns The container element.
     */
    get container(): HTMLElement {
        if (!this.el)
            return null;
        return Select2.getInstance(this.el)?.container;
    }

    /**
     * Returns the combobox provider type.
     * @returns The provider type, or null.
     */
    get type(): ComboboxType {
        if (!this.el)
            return null;

        if (Select2.getInstance(this.el))
            return "select2";

        return null;
    }

    /**
     * Whether the combobox allows multiple selection.
     * @returns True when multiple.
     */
    get isMultiple(): boolean {
        if (!this.el)
            return false;

        const select2 = Select2.getInstance(this.el);
        if (select2)
            return select2.isMultiple;

        return this.el.getAttribute('multiple') != null;
    }

    /**
     * Returns the first selected item.
     * @returns The selected item.
     */
    getSelectedItem(): ComboboxItem {
        const select2 = Select2.getInstance(this.el);
        if (select2) {
            const item = select2.data;
            if (Array.isArray(item))
                return item[0];
            return item;
        }
    }

    /**
     * Returns all selected items.
     * @returns The selected items.
     */
    getSelectedItems(): ComboboxItem[] {
        const select2 = Select2.getInstance(this.el);
        if (select2) {
            const item = select2.data;
            if (Array.isArray(item))
                return item;

            if (!item)
                return [];

            return [item];
        }

        return [];
    }

    /**
     * Returns the current value as a comma-separated string.
     * @returns The value.
     */
    getValue(): string {
        if (!this.el)
            return null;

        const select2 = Select2.getInstance(this.el);
        if (select2) {
            const val = select2.val;
            if (Array.isArray(val))
                return val.join(',');

            return val;
        }

        return this.el.value;
    }

    /**
     * Returns the current values as an array.
     * @returns The values.
     */
    getValues(): string[] {
        if (!this.el)
            return [];

        let val: any;
        const select2 = Select2.getInstance(this.el);
        if (select2)
            val = select2.val;
        else
            val = this.el.value;

        if (Array.isArray(val))
            return val;

        if (val == null || val === "")
            return [];

        return [val];
    }

    /**
     * Sets the current value.
     * @param value - The value to set.
     * @param triggerChange - When true, triggers a change event.
     */
    setValue(value: string, triggerChange = false) {
        if (!this.el)
            return;

        // a value that is cleared replaces the one whose selection may still be loading, e.g. set just before, whose
        // items would show it again when they arrive; a value that is set starts a load of its own, which does so
        if (value == null || value === "")
            this.discardInitSelection();

        const current = this.getValue();
        if (value && value == current && this.isUnlisted()) {
            // it may be in the list now, but it is the same value, so there is no change to tell
            this.refreshSelection();
            return;
        }

        if (value == current || ((value == null || value === "") && (current == null || current === "")))
            return;

        let val: any = value;
        if (value && this.isMultiple) {
            val = value.split(String.fromCharCode(44))
                .map(x => x?.trim() || null)
                .filter(x1 => x1 != null);
        }

        this.el.dataset.comboboxsettingvalue = "true";
        try {
            const select2 = Select2.getInstance(this.el);
            if (select2) {
                select2.val = val;
            }
            else {
                this.el.value = val;
            }

            if (triggerChange) {
                this.el.dataset.select2ChangeTriggered = "true";
                try {
                    Fluent.trigger(this.el, "change");
                } finally {
                    delete this.el.dataset.select2ChangeTriggered;
                }
            }

        } finally {
            delete this.el.dataset.comboboxsettingvalue;
        }
    }

    /**
     * Sets the current values.
     * @param value - The values to set.
     * @param triggerChange - When true, triggers a change event.
     */
    setValues(value: string[], triggerChange = false) {
        if (value == null || value.length === 0) {
            this.setValue(null, triggerChange);
            return;
        }

        this.setValue(value.join(','), triggerChange);
    }

    /**
     * Whether a selected value is shown as one that is not in the list, see {@link ComboboxOptions.keepUnlistedValues}.
     * @param id - The value, or none for any of the selected ones.
     */
    isUnlisted(id?: string): boolean {
        if (!this.keepsUnlisted)
            return false;
        const data = Select2.getInstance(this.el)?.data;
        return (Array.isArray(data) ? data : [data]).some((x: ComboboxItem) => x?.unlisted && (id == null || x.id == id));
    }

    /**
     * Shows the current selection again, e.g. after the texts of the items are changed. It raises no change event.
     */
    refreshSelection(): void {
        const select2 = this.el && Select2.getInstance(this.el);
        const values = this.getValues();
        if (select2 && values.length)
            select2.val = this.isMultiple ? values : values[0];
    }

    /**
     * Closes the dropdown.
     */
    closeDropdown(): void {
        Select2.getInstance(this.el)?.close();
    }

    /**
     * Opens the dropdown.
     */
    openDropdown(): void {
        Select2.getInstance(this.el)?.open();
    }

    /**
     * Returns the combobox instance attached to an element, or null.
     * @param el - The element or collection.
     * @returns The combobox instance, or null.
     */
    static getInstance(el: Element | ArrayLike<Element>): Combobox {
        if (!el || !Select2.getInstance((isArrayLike(el) ? el[0] : el) as HTMLInputElement))
            return null;

        // the one that is created for it, as it knows whether its selection is loading
        return comboboxes.get(isArrayLike(el) ? el[0] : el) ?? new (Combobox as any)({ element: el }, false);
    }
}

/**
 * Strips diacritics from a string for accent-insensitive searching.
 * @param str - The string to process.
 * @returns The string with diacritics removed.
 */
export function stripDiacritics(str: string) {
    if (!str)
        return str;
    return Select2.stripDiacritics(str);
}