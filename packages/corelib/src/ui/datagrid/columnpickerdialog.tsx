import { bindThis } from "@serenity-is/domwise";
import { Column, type ISleekGrid } from "@serenity-is/sleekgrid";
import { UtilityColumns } from "../helpers/utilitycolumns";
import { ColumnPickerDialogTexts, confirmDialog, DialogButton, commonIcons, Fluent, localText, nsSerenity, tryGetText } from "../../base";
import { Router } from "../../compat/router";
import type { IRemoteView } from "../../slick";
import { BaseDialog } from "../dialogs/basedialog";
import { stripDiacritics } from "../editors/combobox";
import { GridUtils } from "../helpers/gridutils";
import { ToolButton, CommonActionKeys } from "../widgets/toolbar";
import type { DataGrid } from "./datagrid";
import { IDataGrid } from "./idatagrid";
import type { QuickSearchArgs } from "./quicksearchinput";

/**
 * Arguments passed to the column picker change callback when columns are
 * toggled, reordered, or restored to defaults.
 */
export type ColumnPickerChangeArgs = {
    /** Columns whose visibility was toggled. */
    toggledColumns: Column[];
    /** Whether columns were reordered. */
    reorderedColumns: boolean;
    /** Whether the default column order/visibility was restored. */
    restoredDefaults: boolean;
};

/**
 * Options for the {@link ColumnPickerDialog}.
 */
export interface ColumnPickerDialogOptions {
    /** Columns to display in the picker, or a function returning them. */
    columns?: Column[] | (() => Column[]);
    /** Default column order, or a function returning it. */
    defaultOrder?: string[] | (() => string[]);
    /** Default visible column ids, or a function returning them. */
    defaultVisible?: string[] | (() => string[]);
    /** Data grid the picker is associated with. */
    dataGrid?: IDataGrid;
    /** SleekGrid instance the picker operates on. */
    sleekGrid?: ISleekGrid;
    /** Callback invoked when the picker state changes. */
    onChange?: (args: ColumnPickerChangeArgs) => Promise<any>;
    /** Custom handler for toggling column visibility. */
    toggleColumns?: (columnIds: string[], show?: boolean) => Column[];
    /** Custom handler for reordering columns. */
    reorderColumns?: (columnIds: string[], setVisible?: string[]) => boolean;
}

/**
 * Dialog that lets users show/hide, reorder, and pin grid columns.
 * @typeParam P - Options type for the dialog.
 */
export class ColumnPickerDialog<P extends ColumnPickerDialogOptions = ColumnPickerDialogOptions> extends BaseDialog<P> {

    static override[Symbol.typeInfo] = this.registerClass(nsSerenity);

    declare private list: HTMLUListElement;
    declare private colById: { [key: string]: Column };
    declare private defaultOrder: string[];
    declare private defaultVisible: string[];
    declare private columns: Column[];
    declare private reorderColumnsHandler: (columnIds: string[], setVisible?: string[]) => boolean;
    declare private toggleColumnsHandler: (columnIds: string[], show?: boolean) => Column[];
    declare private toggleAllCheckbox: HTMLInputElement;
    declare private searchInput: HTMLInputElement;
    declare private sortable: { destroy?: () => void };
    declare private onChangeHandler: (args: ColumnPickerChangeArgs) => PromiseLike<any>;

    /**
     * Creates a column picker dialog.
     * @param opt - Options for the dialog.
     */
    constructor(opt: P) {
        super(opt);

        opt = this.options;

        this.columns = (typeof opt.columns === "function" ? opt.columns() : opt.columns)
            ?? opt.dataGrid?.getGrid()?.getAllColumns?.()
            ?? opt.sleekGrid?.getAllColumns?.()
            ?? [];

        this.columns = this.columns.slice(); // make a copy

        this.defaultOrder = typeof opt.defaultOrder === "function" ? opt.defaultOrder() : opt.defaultOrder;
        this.defaultVisible = typeof opt.defaultVisible === "function" ? opt.defaultVisible() : opt.defaultVisible;

        if (!this.defaultOrder || !this.defaultVisible) {
            const initialColumns = (opt.dataGrid as DataGrid<any>)?.initialSettings?.columns;
            if (initialColumns && initialColumns.length) {
                this.defaultOrder ??= initialColumns.map(x => x.id);
                // in persisted settings, visible is true for shown columns, unlike column.visible which is false for hidden ones, null or true for shown
                this.defaultVisible ??= initialColumns.filter(x => x.visible === true).map(x => x.id);
            }
        }

        this.defaultOrder ??= this.columns.map(x => x.id);
        this.defaultVisible ??= this.columns.filter(x => x.visible !== false).map(x => x.id);
        this.colById = {};
        for (const c of this.columns) {
            this.colById[c.id] = c;
        }

        const sleekGrid = opt.sleekGrid ?? opt.dataGrid?.getGrid();

        this.toggleColumnsHandler = opt.toggleColumns ?? ((columnIds: string[], show?: boolean) => {
            const toggledColumns: Column[] = [];
            for (const columnId of columnIds) {
                const column = this.colById[columnId];
                if (!column)
                    continue;
                show ??= (column?.visible === false);
                if (column.visible === false && show) {
                    column.visible = true;
                }
                else if (column.visible !== false && !show) {
                    column.visible = false;
                }
                else
                    continue;
                toggledColumns.push(column);
            }
            if (toggledColumns.length) {
                sleekGrid?.invalidateColumns();
                return toggledColumns;
            }
        });

        this.reorderColumnsHandler = opt.reorderColumns ?? ((columnIds: string[], setVisible?: string[]) => {
            sleekGrid?.reorderColumns(columnIds, { notify: true, setVisible });
            return true;
        });

        this.onChangeHandler = opt.onChange ?? (args => {
            const persistPromise = Promise.resolve((this.options.dataGrid as any)?.persistSettings?.());
            if (args.toggledColumns?.some(c => c.visible !== false) ||
                args.reorderedColumns ||
                args.restoredDefaults) {
                return persistPromise.then(() => {
                    const sleekGrid = this.options.sleekGrid ?? this.options.dataGrid?.getGrid();
                    const remoteView = sleekGrid?.getData?.() as IRemoteView<any>;
                    if (remoteView?.populate) {
                        remoteView.populate();
                    }
                });
            }
            return persistPromise;
        });

        this.element.on("click", ".toggle-visibility", bindThis(this).handleToggleClick);
    }

    /**
     * Cleans up handlers and delegates to the base destroy.
     */
    public override destroy() {
        this.sortable?.destroy?.();
        delete this.sortable;
        delete this.toggleColumnsHandler;
        delete this.colById;
        delete this.columns;
        delete this.defaultOrder;
        delete this.defaultVisible;
        delete this.onChangeHandler;
        delete this.reorderColumnsHandler;
        delete this.searchInput;
        delete this.toggleAllCheckbox;
        this.element.off("click", this.handleToggleClick);
        super.destroy();
    }

    /**
     * Toggles visibility of the specified columns.
     * @param columnIds - Column ids to toggle.
     * @param show - Whether to show (true) or hide (false) the columns; defaults to toggling.
     * @returns The columns whose visibility changed.
     */
    protected toggleColumns(columnIds: string[], show?: boolean): Column[] {
        const result = this.toggleColumnsHandler(columnIds, show);
        if (result && result.length) {
            this.onChange({ toggledColumns: result, reorderedColumns: false, restoredDefaults: false });
        }
        return result;
    }

    /**
     * Invokes the change callback with the given arguments.
     * @param args - Change arguments.
     * @returns Result of the change callback.
     */
    protected onChange(args: ColumnPickerChangeArgs): PromiseLike<any> {
        return this.onChangeHandler(args);
    }

    /**
     * Handles clicks on a column's visibility toggle.
     * @param e - Mouse event.
     */
    protected handleToggleClick(e: MouseEvent) {
        const columnId = (e.target as HTMLElement)?.closest("li")?.dataset.key;
        if (!columnId)
            return;

        this.toggleColumns([columnId]);

        queueMicrotask(() => { // sortablejs somehow saves checked inputs on touch start, 
            // and restores them on destroy of any sortable instance, so we need to reapply checked states
            const column = this.colById[columnId];
            if (column) {
                const input = this.findItem(columnId)?.querySelector<HTMLInputElement>("input");
                input && (input.checked = column.visible !== false);
            }

            this.updateToggleAllValue();
        });

        this.updateToggleAllValue();
    }

    /**
     * Renders the dialog contents.
     * @returns The rendered dialog content.
     */
    protected override renderContents(): any {
        this.dialogTitle = ColumnPickerDialogTexts.Title;

        return (
            <div class="columns-container">
                <div class="search-bar d-flex align-items-center">
                    <div class="form-check">
                        <input type="checkbox" id={this.uniqueName + "_ToggleAll"} class="form-check-input toggle-all" ref={ref => this.toggleAllCheckbox = ref} onClick={bindThis(this).handleToggleAllClick} />
                    </div>
                    <div class="search-sep" />
                    <div class="s-QuickSearchBar flex-grow-1" ref={bindThis(this).createSearch}>
                    </div>
                    <div class="search-sep" />
                    <div class="btn-group restore-defaults">
                        <button id={this.uniqueName + "_RestoreDefaults"} class="btn btn-sm btn-outline-danger"
                            type="button" title={ColumnPickerDialogTexts.RestoreDefaults} onClick={bindThis(this).handleRestoreDefaults}>
                            <i class={commonIcons.restoreDefaults} />
                        </button>
                        {this.canResetAllSettings() && <>
                            <button type="button" class="btn btn-sm btn-outline-danger dropdown-toggle dropdown-toggle-split"
                                data-bs-toggle="dropdown" aria-expanded="false" title={ColumnPickerDialogTexts.ResetAllSettings}
                                aria-label={ColumnPickerDialogTexts.ResetAllSettings} />
                            <ul class="dropdown-menu dropdown-menu-end">
                                <li><a class="dropdown-item reset-all-settings" href="#" onClick={bindThis(this).handleResetAllSettings}>
                                    {ColumnPickerDialogTexts.ResetAllSettings}</a></li>
                            </ul>
                        </>}
                    </div>
                </div>
                <div class="column-list">
                    <ul ref={ref => this.list = ref} />
                </div>
            </div>
        );
    }

    /**
     * Creates the quick search input in the dialog.
     * @param div - Container element for the search bar.
     */
    protected createSearch(div: HTMLElement) {
        const input = GridUtils.addQuickSearch({ 
            container: div, 
            search: bindThis(this).handleSearch
        });
        input.element.attr("id", this.uniqueName + "_Search");
        this.searchInput = input.domNode;
    }

    /**
     * Reorders columns using the configured handler.
     * @param columnIds - New column order.
     * @param setVisible - Optional column ids to set visible.
     * @param restoredDefaults - Whether this reorder restores defaults.
     */
    protected reorderColumns(columnIds: string[], setVisible?: string[], restoredDefaults?: boolean) {
        if (this.reorderColumnsHandler(columnIds, setVisible)) {
            this.onChange({ toggledColumns: null, reorderedColumns: true, restoredDefaults });
        }
    }

    /** Whether the grid of the picker can reset all its settings, see DataGrid.resetSettings. */
    protected canResetAllSettings(): boolean {
        return typeof (this.options.dataGrid as any)?.resetSettings === "function";
    }

    /**
     * Resets all the settings of the grid, not only its columns, after a confirmation, and closes the picker, see
     * DataGrid.resetSettings.
     */
    protected handleResetAllSettings(e: Event) {
        e?.preventDefault();
        confirmDialog(ColumnPickerDialogTexts.ResetAllSettingsConfirm, () => {
            const dataGrid = this.options.dataGrid as DataGrid<any>;
            this.dialogClose();
            dataGrid?.resetSettings();
        }, { defaultButton: "no" });
    }

    /**
     * Restores the default column order and visibility.
     */
    protected handleRestoreDefaults() {
        this.reorderColumns(this.defaultOrder, this.defaultVisible, true);

        const liByKey: { [key: string]: HTMLElement } = {};
        Array.from(this.list.childNodes)
            .forEach((el: HTMLElement) => {
                liByKey[el.dataset.key] = el;
            });

        let last: HTMLElement = null;
        for (const id of this.defaultOrder) {
            const li = liByKey[id];
            if (!li)
                continue;

            if (last == null)
                this.list.prepend(li);
            else
                Fluent(li).insertAfter(last);

            last = li;
            const key: string = li.dataset.key;
            delete liByKey[key];
        }

        for (const key in liByKey)
            this.list.append(liByKey[key]);

        if (this.defaultVisible) {
            this.list.querySelectorAll<HTMLInputElement>("input.toggle-visibility").forEach(input => input.checked = false);
            for (const id of this.defaultVisible) {
                const li = this.findItem(id);
                if (li) {
                    const input = li.querySelector<HTMLInputElement>("input.toggle-visibility");
                    if (input) {
                        input.checked = true;
                    }
                }
            }
        }

        this.updateToggleAllValue();
    }

    /**
     * Handles clicks on the toggle-all checkbox.
     */
    protected handleToggleAllClick() {
        const show = this.toggleAllCheckbox.checked;
        const columnIds: string[] = [];
        this.list.querySelectorAll<HTMLInputElement>("li:not([hidden]) input.toggle-visibility:not([disabled])").forEach(input => {
            if (!!input.checked !== !!show) {
                input.checked = show;
                const li = input.closest("li");
                const colId = li?.dataset.key;
                if (colId) {
                    columnIds.push(colId);
                }
            }
        });
        this.toggleColumns(columnIds, show);
        this.updateToggleAllValue();
    }

    /**
     * Updates the toggle-all checkbox to reflect the current visibility state.
     * @returns The new checked state of the toggle-all checkbox.
     */
    protected updateToggleAllValue(): boolean {
        const inputs = this.list.querySelectorAll<HTMLInputElement>("li:not([hidden]) input.toggle-visibility:not([disabled])");
        return this.toggleAllCheckbox.checked = inputs.length > 0 && Array.from(inputs).every(x => x.checked);
    }

    /**
     * Filters the column list based on the search query.
     * @param args - Quick search arguments.
     */
    protected handleSearch({ query, done }: QuickSearchArgs): void {
        query = stripDiacritics(query?.trim().toLowerCase() ?? "");
        if (query.length && !this.list.style.height) {
            this.list.style.height = this.list.offsetHeight + "px";
        }
        else if (!query.length && this.list.style.height) {
            this.list.style.height = "";
        }
        let found = false;
        for (const li of Array.from(this.list.children)) {
            const colId = (li as HTMLElement).dataset.key;
            const col = this.colById[colId];
            const title = stripDiacritics(!col ? "" : (this.getTitle(col) ?? "").toLowerCase());
            const match = title.indexOf(query) >= 0;
            (li as HTMLElement).hidden = !match;
            if (match)
                found = true;
        }
        this.updateToggleAllValue();
        done(found);
    }

    /**
     * Creates a toolbar button that opens the column picker dialog.
     * @param optOrDataGrid - Options or a data grid to derive options from.
     * @returns Tool button definition.
     */
    public static createToolButton(optOrDataGrid: IDataGrid | ColumnPickerDialogOptions): ToolButton {
        // for compat
        const opt = optOrDataGrid && 'getGrid' in optOrDataGrid ?
            { dataGrid: optOrDataGrid as IDataGrid } :
            optOrDataGrid as ColumnPickerDialogOptions;

        function onClick() {
            ColumnPickerDialog.openDialog(opt);
        }

        (opt.dataGrid as any)?.element.on('handleroute.' + (opt.dataGrid as any).uniqueName, (e: any, arg: any) => {
            if (arg && !arg.handled && arg.route == "columns") {
                onClick();
            }
        });

        return {
            hint: ColumnPickerDialogTexts.Title,
            action: CommonActionKeys.ColumnPicker,
            cssClass: "column-picker-button",
            icon: commonIcons.columnPicker,
            iconColor: "blue",
            onClick: onClick
        }
    }

    /**
     * Returns the dialog options, sized for the column picker.
     * @returns Dialog options.
     */
    protected override getDialogOptions() {
        const opt = super.getDialogOptions();
        opt.size = "sm";
        opt.width = 300;
        return opt;
    }

    /**
     * Returns no dialog buttons; the picker uses its own controls.
     * @returns Null.
     */
    protected override getDialogButtons(): DialogButton[] {
        return null;
    }

    private getTitle(col: Column) {
        return UtilityColumns.getDisplayName(col);
    }

    private isAlwaysHidden(col: Column): boolean {
        return col.visible === false &&
            col.togglable === false;
    }

    private isTogglable(col: Column): boolean {
        return col.togglable !== false;
    }

    private isMovable(col: Column): boolean {
        return col.movable !== false;
    }

    private getPinInfo(col: Column) {
        const sleekGrid = this.options?.sleekGrid ?? this.options?.dataGrid?.getGrid?.();
        const rtl = sleekGrid?.getOptions?.()?.rtl;
        const layoutInfo = sleekGrid?.getLayoutInfo?.();
        const pinned = col.frozen && layoutInfo?.supportPinnedCols;
        let pinnedRight = pinned && layoutInfo?.supportPinnedEnd && col.frozen === "end";
        if (rtl && pinned) {
            pinnedRight = !pinnedRight;
        }
        return { pinned, pinnedRight };
    }

    private createColumnItem(col: Column): HTMLElement {
        const togglable = this.isTogglable(col);
        const movable = this.isMovable(col);
        const { pinned, pinnedRight } = this.getPinInfo(col);
        const pinText = tryGetText("Controls.ColumnHeaderMenu.Pin");
        const pinHint = (pinned && pinText) ? `${pinText}: ${pinnedRight ? localText("Controls.ColumnHeaderMenu.PinRight", "") : localText("Controls.ColumnHeaderMenu.PinLeft", "")}` : null;
        return (
            <li class={[!togglable && "cant-hide", !movable && "not-movable"]} data-key={col.id} hidden={this.isAlwaysHidden(col)}>
                <div class="form-check">
                    <input type="checkbox" id={this.uniqueName + "_col_" + col.id} class="form-check-input toggle-visibility" disabled={!togglable} checked={col.visible !== false} />
                    <span class="drag-handle" style={{ visibility: !movable && "hidden" }}><i class={commonIcons.dragHandle} /></span>
                    <span class="form-check-label">
                        {this.getTitle(col)}
                        {pinned ? <span class="ms-2 opacity-25" title={pinHint}>{PinImage({ right: pinnedRight })}</span> : null}
                    </span>
                </div>
            </li> as HTMLElement);
    }

    private findItem(columnId: string): HTMLElement {
        return Array.from(this.list?.children ?? []).find(li => (li as HTMLElement).dataset.key === columnId) as HTMLElement;
    }

    private handleSortableEnd(e?: { oldIndex?: number, newIndex?: number }) {
        // it was dropped where it was
        if (e?.oldIndex != null && e.oldIndex === e.newIndex)
            return;

        const newOrder: string[] = Array.from(this.list.children)
            .map(li => (li as HTMLElement).dataset?.key)
            .filter(id => id != null);

        this.reorderColumns(newOrder, null, false);
    }

    /**
     * Creates the list items for all columns.
     */
    protected createColumnItems(): void {
        const columns = this.columns;

        for (const column of columns) {
            this.list.append(this.createColumnItem(column));
        }

        this.updateToggleAllValue();

        if (typeof (globalThis as any).Sortable !== "undefined" && typeof (globalThis as any).Sortable.create !== "undefined") {

            this.sortable?.destroy?.();
            this.sortable = (globalThis as any).Sortable.create(this.list, {
                handle: '.drag-handle, .form-check-label',
                filter: '.not-movable, input',
                group: this.uniqueName + "_group",
                onEnd: bindThis(this).handleSortableEnd
            });
        }
    }

    /**
     * Called when the dialog opens; builds the column list and focuses search.
     */
    protected override onDialogOpen(): void {
        this.createColumnItems();

        super.onDialogOpen();

        this.searchInput?.focus();
    }

    /**
     * Opens a column picker dialog with the given options.
     * @param opt - Options for the dialog.
     */
    static openDialog(opt: ColumnPickerDialogOptions): void {

        const picker = new ColumnPickerDialog(opt);
        picker.dialogOpen();

        if (opt.dataGrid) {
            Router?.dialog?.((opt.dataGrid as any).element, picker.domNode, () => "columns");
        }
    }
}

/** From Bootstrap icons (https://icons.getbootstrap.com/) */
const PinImage = ({ right }: { right?: boolean }) => {
    return <svg xmlns="http://www.w3.org/2000/svg" style={{ transform: right ? "rotate(270deg)" : null, width: "1rem", height: "1rem" }} fill="currentColor" class="bi bi-pin-angle" viewBox="0 0 16 16">
        <path d="M9.828.722a.5.5 0 0 1 .354.146l4.95 4.95a.5.5 0 0 1 0 .707c-.48.48-1.072.588-1.503.588-.177 0-.335-.018-.46-.039l-3.134 3.134a6 6 0 0 1 .16 1.013c.046.702-.032 1.687-.72 2.375a.5.5 0 0 1-.707 0l-2.829-2.828-3.182 3.182c-.195.195-1.219.902-1.414.707s.512-1.22.707-1.414l3.182-3.182-2.828-2.829a.5.5 0 0 1 0-.707c.688-.688 1.673-.767 2.375-.72a6 6 0 0 1 1.013.16l3.134-3.133a3 3 0 0 1-.04-.461c0-.43.108-1.022.589-1.503a.5.5 0 0 1 .353-.146m.122 2.112v-.002zm0-.002v.002a.5.5 0 0 1-.122.51L6.293 6.878a.5.5 0 0 1-.511.12H5.78l-.014-.004a5 5 0 0 0-.288-.076 5 5 0 0 0-.765-.116c-.422-.028-.836.008-1.175.15l5.51 5.509c.141-.34.177-.753.149-1.175a5 5 0 0 0-.192-1.054l-.004-.013v-.001a.5.5 0 0 1 .12-.512l3.536-3.535a.5.5 0 0 1 .532-.115l.096.022c.087.017.208.034.344.034q.172.002.343-.04L9.927 2.028q-.042.172-.04.343a1.8 1.8 0 0 0 .062.46z" />
    </svg>
}