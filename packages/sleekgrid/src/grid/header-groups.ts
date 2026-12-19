import type { Column, ColumnGroup } from "../core/column";

/** A cell of a header row of the column groups. */
export interface HeaderGroupSpan {
    /** The group, or null for the columns that have none at the level. */
    group: ColumnGroup | null;
    /** The index of the first column under it. */
    first: number;
    /** The index of the last column under it. */
    last: number;
}

/** Returns the number of the header rows that the groups of the columns need. */
export function getHeaderGroupDepth(columns: Column[]): number {
    return columns.reduce((depth, column) => Math.max(depth, column.headerGroups?.length ?? 0), 0);
}

const keyOf = (group: ColumnGroup) => group.id ?? group.name;

/**
 * Gets the cells of a header row of the column groups. Adjacent columns share a cell when all of their groups down to the
 * level are the same, or when they have the same groups over them and none at the level, which makes an empty cell.
 * @param columns - The visible columns in their order.
 * @param level - The level of the row, 0 for the top one.
 * @param bandOf - Tells which part of the grid a column is in, as a cell can't go over both pinned columns and others.
 */
export function getHeaderGroupSpans(columns: Column[], level: number, bandOf: (index: number) => unknown): HeaderGroupSpan[] {
    const spans: HeaderGroupSpan[] = [];
    const sameGroup = (a: Column, b: Column) => {
        for (let i = 0; i <= level; i++) {
            const x = a.headerGroups?.[i], y = b.headerGroups?.[i];
            if (x !== y && (!x || !y || keyOf(x) !== keyOf(y)))
                return false;
        }
        return true;
    };

    columns.forEach((column, index) => {
        const current = spans[spans.length - 1];
        if (current && sameGroup(columns[index - 1], column) && bandOf(index - 1) === bandOf(index))
            current.last = index;
        else
            spans.push({ group: column.headerGroups?.[level] ?? null, first: index, last: index });
    });

    return spans;
}
