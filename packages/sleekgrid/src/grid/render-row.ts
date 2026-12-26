import { escapeHtml, type IDataView } from "../core";
import type { Column, ColumnMetadata } from "../core/column";
import type { CellRenderArgs, RowRenderArgs } from "./render-args";
import { renderCell } from "./render-cell";

/**
 * Renders a row shell and iterates its cells, delegating to {@link renderCell}.
 * Handles Add-New row styling, metadata-driven `colspan` and pinned-band buffers.
 * @template TItem - Data item type.
 * @param args - Row render arguments including range buffers and cached helpers.
 */
export function renderRow<TItem>(this: void, args: RowRenderArgs<TItem>): void {

    const { activeRow, colLeft, colRight, grid, item, frozenPinned, range, row, sbStart, sbCenter, sbEnd } = args;
    const { pinnedStartLast, pinnedEndFirst, frozenTopLast, frozenBottomFirst } = frozenPinned;
    const dataLoading = row < grid.getDataLength() && !item;
    const cols = grid.getColumns();
    const data = grid.getData() as IDataView<TItem>;
    const stripe = data.getRowStripe ? data.getRowStripe(row) : (row % 2 == 1 ? "odd" : "even");
    let rowCss = "slick-row" +
        (row <= frozenTopLast || frozenBottomFirst <= row ? ' frozen' : '') +
        (dataLoading ? " loading" : "") +
        (activeRow === row ? " active" : "") +
        (stripe ? " " + stripe : "");

    // the row for adding records, which is after the others
    if (item == null && row >= grid.getDataLength())
        rowCss += " " + grid.getOptions().addNewRowCssClass;

    const itemMetadata = data.getItemMetadata?.(row);

    if (itemMetadata && itemMetadata.cssClasses) {
        rowCss += " " + itemMetadata.cssClasses;
    }

    const rowTag = `<div class="${escapeHtml(rowCss)}" data-row="${row}">`;

    sbCenter.push(rowTag);

    if (frozenPinned.pinnedStartLast >= 0) {
        sbStart.push(rowTag);
    }

    if (frozenPinned.pinnedEndFirst != Infinity) {
        sbEnd.push(rowTag);
    }

    let colspan: number | "*", col: Column;
    for (let cell = 0, colCount = cols.length; cell < colCount; cell++) {
        let colMetadata: ColumnMetadata = null;
        col = cols[cell];
        colspan = 1;

        if (itemMetadata && itemMetadata.columns) {
            colMetadata = itemMetadata.columns[col.id] || itemMetadata.columns[cell];
            colspan = (colMetadata && colMetadata.colspan) || 1;
            if (colspan === "*") {
                colspan = colCount - cell;
            }
        }

        const pinnedStart = cell <= pinnedStartLast;
        const pinnedEnd = cell >= pinnedEndFirst;
        // Do not render cells outside of the viewport.
        if (pinnedStart || pinnedEnd || colRight[Math.min(colCount - 1, cell + colspan - 1)] > range.leftPx) {
            if (!(pinnedStart || pinnedEnd) && colLeft[cell] > range.rightPx) {
                // All remaining center columns are outside the range, but pinned-end
                // columns must still be rendered, so skip to the pinned-end band.
                if (pinnedEndFirst == Infinity)
                    break;
                cell = pinnedEndFirst - 1;
                continue;
            }
            const cellArgs = args as unknown as CellRenderArgs<TItem>;
            cellArgs.cell = cell;
            cellArgs.colspan = colspan;
            cellArgs.colMetadata = colMetadata;
            cellArgs.sb = pinnedStart ? sbStart : pinnedEnd ? sbEnd : sbCenter;
            renderCell(cellArgs);
        }

        if (colspan > 1) {
            cell += (colspan - 1);
        }
    }

    // an empty cell that fills the rest of the width of the main pane, for the lines and the fills of the row; it has
    // no column, so the grid leaves it out of the cells of the row, see SleekGrid.ensureCellNodesInRowsCache
    if (grid.getOptions().fillRows !== false)
        sbCenter.push('<div class="slick-cell sg-fill" aria-hidden="true"></div>');

    sbCenter.push("</div>");

    if (pinnedStartLast >= 0) {
        sbStart.push("</div>");
    }

    if (pinnedEndFirst != Infinity) {
        sbEnd.push("</div>");
    }
}
