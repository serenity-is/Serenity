import { Column, FormatterContext, type CellKeyboardEvent } from "@serenity-is/sleekgrid";
import { Fluent } from "../../base";
import { toGrouping } from "../../compat";
import { SlickFormatting } from "../helpers/slickformatting";
import { SlickTreeHelper } from "../helpers/slicktreehelper";
import { DataGrid } from "./datagrid";

/**
 * Adds tree / hierarchy support to a {@link DataGrid} by handling indentation,
 * expand/collapse toggles, and parent-before-child ordering.
 * Attach by constructing the mixin with the target grid and hierarchy options.
 * @typeParam TItem - Row type displayed in the grid.
 */
export class TreeGridMixin<TItem> {

    /** Underlying data grid this mixin is attached to. */
    declare private dataGrid: DataGrid<TItem, any>;

    /**
     * Creates a tree mixin for the specified grid.
     * @param options - Hierarchy configuration including grid reference and parent id accessor.
     */
    constructor(private options: TreeGridMixinOptions<TItem>) {
        const dg = this.dataGrid = options.grid;
        const idProperty = (dg as any).getIdProperty();
        const getId = (item: TItem) => (item as any)[idProperty];

        const gridContainer = dg.domNode.querySelector('.grid-container');
        if (gridContainer) {
            Fluent.on(gridContainer, "click", (e) => {
                if ((e.target as HTMLElement).classList.contains('s-TreeToggle')) {
                    const src = dg.sleekGrid.getCellFromEvent(e);
                    if (src.cell >= 0 &&
                        src.row >= 0) {
                        SlickTreeHelper.toggleClick<TItem>(e as any, src.row, src.cell, dg.view, getId);
                    }
                }
            });
        }

        // the rows that are shown at the top although they have a parent, as it is also one of their children
        const cutOff = new Set<any>();
        const getParentId = (item: TItem) => cutOff.has(getId(item)) ? null : options.getParentId(item);

        dg.onFiltering.subscribe((e) => {
            if (!e.ignoreCollapsed)
                e.isMatch = SlickTreeHelper.filterById(e.item, dg.view, getParentId);
        });

        dg.onProcessData.subscribe((e) => {
            // the rows that are still there stay as the user left them
            const collapsed = new Map<any, boolean>((dg.view?.getItems?.() ?? []).map(x => [getId(x), !!(x as any)._collapsed]));
            cutOff.clear();
            e.response.Entities = TreeGridMixin.applyTreeOrdering(e.response.Entities, getId, options.getParentId, cutOff);
            SlickTreeHelper.setIndents(e.response.Entities, getId, getParentId,
                (options.initialCollapse && options.initialCollapse()) || false);
            for (const item of e.response.Entities ?? []) {
                const state = collapsed.get(getId(item));
                if (state != null)
                    (item as any)._collapsed = state;
            }
        });

        dg.sleekGrid?.onKeyDown?.subscribe(e => this.handleKeyDown(e, getId));

        if (options.toggleField) {
            const col = dg.allColumns?.find(x => x.field == options.toggleField || x.id == options.toggleField) as Column<TItem>;
            if (col) {
                col.format = SlickFormatting.treeToggle(() => dg.view, getId,
                    col.format || ((ctx: FormatterContext<TItem>) => ctx.escape()));
            }
        }
    }

    /** Collapses the active row with the left arrow key, and expands it with the right one, if it has children. */
    private handleKeyDown(e: CellKeyboardEvent, getId: (item: TItem) => any): void {
        if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey)
            return;

        const grid = this.dataGrid.sleekGrid;
        const view = this.dataGrid.view;
        const active = grid?.getActiveCell?.();
        const item: any = active && view?.getItem(active.row);
        if (!item || item.__nonDataRow)
            return;

        // in the other cells the keys go to the next cell
        const column = grid.getColumns()[active.cell];
        if (grid.getOptions().enableCellNavigation !== "row" &&
            column?.field !== this.options.toggleField && column?.id !== this.options.toggleField)
            return;

        const next: any = view.getItemByIdx(view.getIdxById(getId(item)) + 1);
        const collapse = e.key === (grid.getOptions().rtl ? "ArrowRight" : "ArrowLeft");
        if (!((next?._indent ?? 0) > (item._indent ?? 0)) || !!item._collapsed === collapse)
            return;

        e.preventDefault();
        e.stopImmediatePropagation();
        item._collapsed = collapse;
        view.updateItem(getId(item), item);
    }

    /**
     * Toggles all rows between collapsed and expanded.
     * If every row is collapsed, all rows are expanded and vice versa.
     */
    toggleAll(): void {
        SlickTreeHelper.setCollapsed(this.dataGrid.view.getItems(),
            !this.dataGrid.view.getItems().every(x => (x as any)._collapsed == true));

        this.dataGrid.view.setItems(this.dataGrid.view.getItems(), true);
    }

    /** Collapses all rows in the associated grid. */
    collapseAll(): void {
        SlickTreeHelper.setCollapsed(this.dataGrid.view.getItems(), true);
        this.dataGrid.view.setItems(this.dataGrid.view.getItems(), true);
    }

    /** Expands all rows in the associated grid. */
    expandAll(): void {
        SlickTreeHelper.setCollapsed(this.dataGrid.view.getItems(), false);
        this.dataGrid.view.setItems(this.dataGrid.view.getItems(), true);
    }

    /**
     * Reorders a set of items so that parents comes before their children.
     * This method is required for proper tree ordering, as it is not so easy to perform with SQL.
     * @param items list of items to be ordered
     * @param getId a delegate to get ID of a record (must return same ID with grid identity field)
     * @param getParentId a delegate to get parent ID of a record
     */
    static applyTreeOrdering<TItem>(items: TItem[], getId: (item: TItem) => any, getParentId: (item: TItem) => any,
        cutOff?: Set<any>): TItem[] {
        const result: TItem[] = [];

        const byId = toGrouping(items, getId);
        const byParentId = toGrouping(items, getParentId);
        const visited: Record<string, boolean> = {};
        const added = new Set<TItem>();

        function takeChildren(theParentId: any) {
            if (visited[theParentId])
                return;

            visited[theParentId] = true;
            for (const child of (byParentId[theParentId] || [])) {
                if (added.has(child))
                    continue;
                added.add(child);
                result.push(child);
                takeChildren(getId(child));
            }
        }

        for (const item of items) {
            const parentId = getParentId(item);
            if (parentId == null ||
                !((byId[parentId] || []).length)) {
                added.add(item);
                result.push(item);
                takeChildren(getId(item));
            }
        }

        // the ones that are left are in a loop, e.g. two rows that are the parents of each other
        for (const item of items) {
            if (added.has(item))
                continue;
            cutOff?.add(getId(item));
            added.add(item);
            result.push(item);
            takeChildren(getId(item));
        }

        return result;
    }
}

/**
 * Options for {@link TreeGridMixin}.
 * @typeParam TItem - Row type displayed in the grid.
 */
export interface TreeGridMixinOptions<TItem> {
    /** Target data grid to enhance with tree behaviour. */
    grid: DataGrid<TItem, any>;
    /** Callback that returns the parent identifier for a row. */
    getParentId: (item: TItem) => any;
    /** Field / column id where the expand/collapse toggle is rendered. */
    toggleField: string;
    /** Optional callback that controls whether rows start collapsed. */
    initialCollapse?: () => boolean;
}
