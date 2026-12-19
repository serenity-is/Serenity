import type { Column, ColumnGroup } from "../core/column";

/**
 * A group of columns in a tree of columns, which is displayed over them with a header of its own.
 */
export interface TreeColumnGroup<TItem = any> extends ColumnGroup {
    /** The columns, and the groups, under this group. */
    columns: TreeColumn<TItem>[];
    /** Whether the columns of the group are included in {@link TreeColumns.visibleColumns}, `true` by default. */
    visible?: boolean;
}

/**
 * A node of a tree of columns: a column of the grid, or a group with nested `columns`.
 */
export type TreeColumn<TItem = any> = Column<TItem> | TreeColumnGroup<TItem>;

/**
 * Minimal grid surface consumed by {@link TreeColumns} for reordering.
 */
export interface TreeColumnsGrid {
    getColumnIndex(id: string): number;
}

function isGroup<TItem>(node: TreeColumn<TItem>): node is TreeColumnGroup<TItem> {
    return Array.isArray((node as TreeColumnGroup<TItem>)?.columns);
}

function filterNodes<TItem>(nodes: TreeColumn<TItem>[], condition: (node: TreeColumn<TItem>) => boolean): TreeColumn<TItem>[] {
    const result: TreeColumn<TItem>[] = [];
    for (const node of nodes) {
        if (!condition(node))
            continue;

        if (!isGroup(node)) {
            result.push(node);
            continue;
        }

        const columns = filterNodes(node.columns, condition);
        if (columns.length)
            result.push({ ...node, columns });
    }
    return result;
}

function leavesOf<TItem>(nodes: TreeColumn<TItem>[]): Column<TItem>[] {
    return nodes.flatMap(node => isGroup(node) ? leavesOf(node.columns) : [node]);
}

function depthOf(nodes: TreeColumn[]): number {
    return nodes.reduce((depth, node) => Math.max(depth, 1 + (isGroup(node) ? depthOf(node.columns) : 0)), 0);
}

/**
 * Columns that are defined as a tree, i.e. grouped under headers of their own. A grid has a flat list of columns, so pass
 * {@link TreeColumns.extractColumns} to it, whose columns know the groups over them by `headerGroups`:
 * @example
 * new SleekGrid(container, data, new TreeColumns([
 *     { field: "Name" },
 *     { id: "y2026", name: "2026", columns: [{ field: "Q1" }, { field: "Q2" }] }
 * ]).extractColumns(), options);
 * @typeParam TItem - The type of the rows.
 */
export class TreeColumns<TItem = any> {

    declare private treeColumns: TreeColumn<TItem>[];

    /** Index of the columns and the groups by their `id`, populated during {@link TreeColumns.init}. */
    columnsById: { [key: string]: TreeColumn<TItem> } = {};

    /**
     * @param treeColumns - The columns and the groups, which may be nested.
     */
    constructor(treeColumns: TreeColumn<TItem>[]) {
        this.treeColumns = treeColumns;
        this.init();
    }

    /**
     * Indexes the tree, and sets the `headerGroups` of its columns. Call it again after changing the tree.
     */
    init(): void {
        this.columnsById = {};
        this.initNodes(this.treeColumns, []);
    }

    private initNodes(nodes: TreeColumn<TItem>[], groups: ColumnGroup[]) {
        for (const node of nodes) {
            if (node.id != null)
                this.columnsById[node.id] = node;

            if (isGroup(node))
                this.initNodes(node.columns, [...groups, node]);
            else if (groups.length)
                node.headerGroups = groups;
            else
                delete node.headerGroups;
        }
    }

    /**
     * Returns whether any of the columns is in a group.
     */
    hasDepth(): boolean {
        return this.treeColumns.some(isGroup);
    }

    /**
     * Returns the tree passed to the constructor.
     */
    getTreeColumns(): TreeColumn<TItem>[] {
        return this.treeColumns;
    }

    /**
     * Returns the columns of the tree without the groups, in their order, for a grid.
     */
    extractColumns(): Column<TItem>[] {
        return leavesOf(this.treeColumns);
    }

    /**
     * Returns the number of the levels of the tree, 1 when there are no groups.
     */
    getDepth(): number {
        return Math.max(1, depthOf(this.treeColumns));
    }

    /**
     * Returns the columns and the groups at a level of the tree.
     * @param depth - The level, 0 for the top one.
     */
    getColumnsInDepth(depth: number): TreeColumn<TItem>[] {
        let nodes = this.treeColumns;
        for (let i = 0; i < depth; i++)
            nodes = nodes.flatMap(node => isGroup(node) ? node.columns : []);
        return nodes;
    }

    /**
     * Returns the columns under groups, at any level.
     * @param groups - The group, or the groups.
     */
    getColumnsInGroup(groups: TreeColumn<TItem> | TreeColumn<TItem>[]): Column<TItem>[] {
        return leavesOf(Array.isArray(groups) ? groups : [groups]);
    }

    /**
     * Returns the tree without the columns and the groups whose `visible` is `false`.
     */
    visibleColumns(): TreeColumn<TItem>[] {
        return this.filter(node => node.visible !== false);
    }

    /**
     * Returns the tree with the nodes that meet a condition, without the groups that have no columns left. The groups are
     * copies, so this tree is not changed, while the columns are the same objects.
     * @param condition - Tells whether to keep a column or a group. The columns of a group that is left out are left out too.
     */
    filter(condition: (node: TreeColumn<TItem>) => boolean): TreeColumn<TItem>[] {
        return filterNodes(this.treeColumns, condition);
    }

    /**
     * Reorders the tree as the columns of a grid are, e.g. after they are dragged. A group is where its first column is.
     * @param grid - The grid, or anything that knows the indexes of the columns. The ones it doesn't have come first.
     */
    reOrder(grid: TreeColumnsGrid): void {
        const indexOf = (node: TreeColumn<TItem>): number => {
            const own = node.id == null ? null : grid.getColumnIndex(node.id);
            if (own != null || !isGroup(node))
                return own ?? -1;
            const indexes = leavesOf(node.columns).map(x => grid.getColumnIndex(x.id)).filter(x => x != null);
            return indexes.length ? Math.min(...indexes) : -1;
        };

        const sort = (nodes: TreeColumn<TItem>[]) => {
            const indexes = new Map(nodes.map(node => [node, indexOf(node)]));
            nodes.sort((a, b) => indexes.get(a) - indexes.get(b));
            nodes.forEach(node => isGroup(node) && sort(node.columns));
        };

        sort(this.treeColumns);
    }

    /**
     * Returns a column, or a group, by its id.
     * @param id - The id to find.
     */
    getById(id: string): TreeColumn<TItem> | undefined {
        return this.columnsById[id];
    }

    /**
     * Returns the columns, or the groups, with the ids.
     * @param ids - The ids in the order to return, `undefined` for the ones that are not in the tree.
     */
    getInIds(ids: string[]): (TreeColumn<TItem> | undefined)[] {
        return ids.map(id => this.columnsById[id]);
    }
}
