import type { ForceFitLimits, GridOptions } from "../core";
import { resolveForceFitLimits } from "../core/column-fit";
import type { Column } from "../core/column";
import type { EditorLock } from "../core/editing";

/**
 * Attaches drag-to-resize handlers to header cells. Creates resizable handles,
 * tracks drag deltas and calls `colResizing`/`colResized` to apply/live-preview widths.
 * @template TItem - Row item type.
 * @param opts.absoluteColMinWidth - Absolute minimum column width in pixels.
 * @param opts.container - Grid container element.
 * @param opts.cols - Ordered column definitions (mutated in place for widths).
 * @param opts.colResizing - Callback invoked continuously while dragging.
 * @param opts.colResized - Callback invoked on drag end (notifies `onColumnsResized`).
 * @param opts.disposer - Abort controller owning the listener lifetimes.
 * @param opts.headerColsElements - Header column container elements per band.
 * @param opts.getEditorLock - Accessor for the editor lock (commit/cancel on resize start).
 * @param opts.options - Grid options relevant to resizing (`forceFitColumns`, `forceFitLimits`, `rtl`).
 * With both `forceFitColumns` and `forceFitLimits`, only the dragged column changes, `colResizing` fits the
 * others around it, and the column keeps its width after the drag (`fitFixed`).
 * @param opts.removeNode - DOM remover owned by the grid.
 */
export function setupColumnResize<TItem>(this: void, { absoluteColMinWidth, container,
    cols, colResizing, colResized, disposer, headerColsElements, getEditorLock, options, removeNode
}: {
    absoluteColMinWidth: number,
    disposer: AbortController
    cols: Column<TItem>[],
    colResizing: (cell: number) => void,
    colResized: (invalidateAll: boolean, cell: number) => void,
    container: HTMLElement,
    getEditorLock: () => EditorLock,
    headerColsElements: HTMLElement[],
    options: Pick<GridOptions, "forceFitColumns" | "forceFitLimits" | "rtl">,
    removeNode: (node: Element) => void,
}): void {
    let resizingCell: number, pageX: number, minPageX: number, maxPageX: number;
    // fitting with limits lets the grid scroll, so the columns around do not give way to the dragged one
    const fitLimited = !!options.forceFitColumns && resolveForceFitLimits(options.forceFitLimits) != null;
    const forceFit = !!options.forceFitColumns && !fitLimited;

    let headerColEls: Element[] = [];
    headerColsElements.forEach(hcols => {
        headerColEls = headerColEls.concat(Array.from(hcols.children)
            .filter(x => x.classList.contains("slick-header-column")));
    });

    let firstResizable: number, lastResizable: number;
    headerColEls.forEach((el, i) => {
        if (i >= cols.length)
            return;
        const handle = el.querySelector(".slick-resizable-handle");
        handle && removeNode(handle);
        if (cols[i].resizable) {
            if (firstResizable === undefined) {
                firstResizable = i;
            }
            lastResizable = i;
        }
    });

    if (firstResizable === undefined) {
        return;
    }

    const docMouseMove = (e: MouseEvent) => {
        if (resizingCell == null)
            return;
        let dist;
        const thisPageX = e.pageX;
        dist = Math.min(maxPageX, Math.max(minPageX, thisPageX)) - pageX;

        if (options.rtl) {
            dist = -dist;
        }

        if (isNaN(dist)) {
            return;
        }
        if (fitLimited) {
            const c = cols[resizingCell];
            c.width = Math.max(columnMinWidth(c, absoluteColMinWidth), Math.min(columnMaxWidth(c), c.previousWidth + dist));
        }
        else {
            shrinkOrStretchColumn({
                cols: cols,
                cell: resizingCell,
                dist,
                forceFit,
                absoluteColMinWidth: absoluteColMinWidth
            });
        }
        colResizing(resizingCell);
    };

    const docMouseUp = (e: any) => {
        document.removeEventListener('mousemove', docMouseMove);
        document.removeEventListener('mouseup', docMouseUp);
        container.classList.remove('slick-column-resizing');

        // the click that ends the drag is not a click on the header, e.g. to sort by the column: when the column was
        // made narrower, the mouse is released over its header, which is where the click goes; it comes right after
        // the mouseup, before the timeout that stops waiting for it
        const swallowClick = (ev: Event) => ev.stopPropagation();
        container.addEventListener("click", swallowClick, { capture: true, once: true });
        setTimeout(() => container.removeEventListener("click", swallowClick, { capture: true }), 0);

        let invalidateAll = false;
        for (let j = 0; j < headerColEls.length; j++) {
            const c = cols[j];
            const newWidth = (headerColEls[j] as HTMLElement).offsetWidth;

            if (c.previousWidth !== newWidth && c.rerenderOnResize) {
                invalidateAll = true;
            }
        }
        if (fitLimited) {
            const c = cols[resizingCell];
            c.baseWidth = c.fittedWidth = c.width;
            c.fitFixed = true;
        }
        colResized(invalidateAll, resizingCell);
        resizingCell = null;
    };

    const mouseDown = (e: MouseEvent) => {
        if (!getEditorLock().commitCurrentEdit()) {
            e.preventDefault();
            return;
        }

        resizingCell = Number((e.target as HTMLElement)?.closest?.<HTMLElement>(".slick-header-column")?.dataset?.c ?? "");
        if (isNaN(resizingCell)) {
            return;
        }

        pageX = e.pageX;

        // lock each column's width option to current width
        headerColEls.forEach((e, z) => {
            cols[z].previousWidth = (e as HTMLElement).offsetWidth;
        });

        if (fitLimited) {
            const c = cols[resizingCell];
            const shrink = Math.max(0, c.previousWidth - columnMinWidth(c, absoluteColMinWidth));
            const stretch = Math.min(100000, Math.max(0, columnMaxWidth(c) - c.previousWidth));
            minPageX = pageX - (options.rtl ? stretch : shrink);
            maxPageX = pageX + (options.rtl ? shrink : stretch);
        }
        else {
            ({ maxPageX, minPageX } = calcMinMaxPageXOnDragStart({
                cols: cols,
                cell: resizingCell,
                pageX,
                absoluteColMinWidth,
                forceFit,
                rtl: options.rtl
            }));
        }
        document.addEventListener('mousemove', docMouseMove, { signal: disposer.signal });
        document.addEventListener('mouseup', docMouseUp, { signal: disposer.signal });
        container.classList.add("slick-column-resizing");
        e.preventDefault();
    };

    headerColEls.forEach((headerEl, cell) => {
        if (cell < firstResizable || (forceFit && cell >= lastResizable)) {
            return;
        }

        const handle = headerEl.appendChild(<div class="slick-resizable-handle" /> as HTMLElement);
        handle.addEventListener("mousedown", mouseDown, { signal: disposer.signal });
    });
}

/**
 * Auto-distributes column widths to fit the available viewport width.
 * Shrinks then grows resizable columns respecting `minWidth`/`maxWidth`.
 * @param cols - Columns to autosize (mutated in place via `.width`).
 * @param availWidth - Available width to fit into.
 * @param absoluteColMinWidth - Global minimum column width.
 * @returns `true` when any `rerenderOnResize` column changed width (re-render required).
 */
export function autosizeColumns(cols: Column[], availWidth: number, absoluteColMinWidth: number): boolean {
    let i, c,
        widths = [],
        shrinkLeeway = 0,
        total = 0,
        prevTotal;

    for (i = 0; i < cols.length; i++) {
        c = cols[i];
        widths.push(c.width);
        total += c.width;
        if (c.resizable) {
            shrinkLeeway += c.width - Math.max(c.minWidth, absoluteColMinWidth);
        }
    }

    // shrink
    prevTotal = total;
    while (total > availWidth && shrinkLeeway) {
        const shrinkProportion = (total - availWidth) / shrinkLeeway;
        for (i = 0; i < cols.length && total > availWidth; i++) {
            c = cols[i];
            const width = widths[i];
            if (!c.resizable || width <= c.minWidth || width <= absoluteColMinWidth) {
                continue;
            }
            const absMinWidth = Math.max(c.minWidth, absoluteColMinWidth);
            let shrinkSize = Math.floor(shrinkProportion * (width - absMinWidth)) || 1;
            shrinkSize = Math.min(shrinkSize, width - absMinWidth);
            total -= shrinkSize;
            shrinkLeeway -= shrinkSize;
            widths[i] -= shrinkSize;
        }
        if (prevTotal <= total) {  // avoid infinite loop
            break;
        }
        prevTotal = total;
    }

    // grow
    prevTotal = total;
    while (total < availWidth) {
        const growProportion = availWidth / total;
        for (i = 0; i < cols.length && total < availWidth; i++) {
            c = cols[i];
            const currentWidth = widths[i];
            // like the other checks of maxWidth, an empty one, which may be null as well, means no limit
            const maxWidth = c.maxWidth || Infinity;
            let growSize;

            if (!c.resizable || maxWidth <= currentWidth) {
                growSize = 0;
            } else {
                growSize = Math.min(Math.floor(growProportion * currentWidth) - currentWidth, maxWidth - currentWidth) || 1;
            }
            total += growSize;
            widths[i] += (total <= availWidth ? growSize : 0);
        }
        if (prevTotal >= total) {  // avoid infinite loop
            break;
        }
        prevTotal = total;
    }

    let reRender = false;
    for (i = 0; i < cols.length; i++) {
        if (cols[i].rerenderOnResize && cols[i].width != widths[i]) {
            reRender = true;
        }
        cols[i].width = widths[i];
    }

    return reRender;
}

function columnMinWidth(c: Column, absoluteColMinWidth: number): number {
    return Math.max(c.minWidth || 0, absoluteColMinWidth);
}

function columnMaxWidth(c: Column): number {
    // like the other checks of maxWidth, an empty one means no limit
    return c.maxWidth || Infinity;
}

/**
 * Fits the columns to the available width within `limits`, starting from their base widths (`baseWidth`)
 * instead of their current widths, so fitting again does not drift. A column whose width changed since it was
 * last fitted takes that width as its new base. Columns that are not resizable, that the user resized
 * (`fitFixed`) or that are `pinned` keep their widths. The others shrink in proportion to how much they may
 * shrink, and grow in proportion to their base widths, each between its floor and its cap. The floor is the one
 * of the limits or the `minFitWidth` of the column, whichever is larger.
 * @param cols - Columns to fit (mutated in place via `.width`, `.baseWidth`, `.fittedWidth`).
 * @param availWidth - Available width to fit into.
 * @param absoluteColMinWidth - Global minimum column width.
 * @param limits - The limits of fitting.
 * @param opt.fit - When `false`, gives the columns back their base widths instead of fitting them.
 * @param opt.pinned - Index of a column to keep at its current width, e.g. the one being dragged.
 * @returns `true` when any `rerenderOnResize` column changed width (re-render required).
 */
export function fitColumnsWithLimits(cols: Column[], availWidth: number, absoluteColMinWidth: number,
    limits: ForceFitLimits, opt?: { fit?: boolean, pinned?: number }): boolean {
    const n = cols.length;
    const fit = opt?.fit ?? true;
    const base: number[] = [], lo: number[] = [], hi: number[] = [], widths: number[] = [];
    let total = 0;

    for (let i = 0; i < n; i++) {
        const c = cols[i];
        if (c.baseWidth == null || c.fittedWidth !== c.width) {
            c.baseWidth = c.width;
            c.fitFixed = false;
        }

        let b = c.baseWidth;
        if (!fit || !c.resizable || c.fitFixed || i === opt?.pinned) {
            lo[i] = hi[i] = b;
        }
        else {
            const colMin = columnMinWidth(c, absoluteColMinWidth);
            const colMax = columnMaxWidth(c);
            b = Math.max(colMin, Math.min(colMax, b));
            lo[i] = Math.max(colMin, Math.min(b, Math.ceil(Math.max((limits.minRatio ?? 0) * b, limits.minWidth ?? 0, c.minFitWidth ?? 0))));
            hi[i] = Math.min(colMax, Math.max(b, Math.floor(Math.min((limits.maxRatio ?? Infinity) * b, limits.maxWidth ?? Infinity))));
        }
        base[i] = widths[i] = b;
        total += b;
    }

    if (fit && total > availWidth) {
        // shrink in proportion to what each column may give
        const need = total - availWidth;
        let leeway = 0;
        for (let i = 0; i < n; i++)
            leeway += base[i] - lo[i];

        if (leeway <= need) {
            for (let i = 0; i < n; i++)
                widths[i] = lo[i];
        }
        else if (leeway > 0) {
            let shrunk = 0;
            for (let i = 0; i < n; i++) {
                const size = Math.floor(need * (base[i] - lo[i]) / leeway);
                widths[i] = base[i] - size;
                shrunk += size;
            }
            for (let i = 0; i < n && shrunk < need; i++) {
                if (widths[i] > lo[i]) {
                    widths[i]--;
                    shrunk++;
                }
            }
        }
    }
    else if (fit && total < availWidth) {
        // grow in proportion to the base widths, a column that reaches its cap leaves the rest to the others
        let active: number[] = [];
        let fixedTotal = 0;
        for (let i = 0; i < n; i++) {
            if (hi[i] > base[i] && base[i] > 0)
                active.push(i);
            else
                fixedTotal += base[i];
        }

        while (active.length) {
            let activeBase = 0;
            for (const i of active)
                activeBase += base[i];
            const factor = (availWidth - fixedTotal) / activeBase;
            const capped = active.filter(i => base[i] * factor >= hi[i]);
            if (!capped.length) {
                for (const i of active)
                    widths[i] = Math.floor(base[i] * factor);
                break;
            }
            for (const i of capped) {
                widths[i] = hi[i];
                fixedTotal += hi[i];
            }
            active = active.filter(i => capped.indexOf(i) < 0);
        }

        let sum = 0;
        for (let i = 0; i < n; i++)
            sum += widths[i];
        for (const i of active) {
            if (sum >= availWidth)
                break;
            if (widths[i] < hi[i]) {
                widths[i]++;
                sum++;
            }
        }
    }

    let reRender = false;
    for (let i = 0; i < n; i++) {
        const c = cols[i];
        if (c.rerenderOnResize && c.width != widths[i]) {
            reRender = true;
        }
        c.width = c.fittedWidth = widths[i];
    }

    return reRender;
}

function shrinkOrStretchColumn({ absoluteColMinWidth, cols, dist, cell: cell, forceFit }: {
    absoluteColMinWidth: number,
    cols: Column[],
    cell: number,
    dist: number,
    forceFit: boolean
}): void {
    let c: Column, j: number, x: number, actualMinWidth: number;

    if (dist < 0) { // shrink column
        x = dist;

        for (j = cell; j >= 0; j--) {
            c = cols[j];
            if (c.resizable) {
                actualMinWidth = Math.max(c.minWidth || 0, absoluteColMinWidth);
                if (x && c.previousWidth + x < actualMinWidth) {
                    x += c.previousWidth - actualMinWidth;
                    c.width = actualMinWidth;
                } else {
                    c.width = c.previousWidth + x;
                    x = 0;
                }
            }
        }

        if (forceFit) {
            x = -dist;
            for (j = cell + 1; j < cols.length; j++) {
                c = cols[j];
                if (c.resizable) {
                    if (x && c.maxWidth && (c.maxWidth - c.previousWidth < x)) {
                        x -= c.maxWidth - c.previousWidth;
                        c.width = c.maxWidth;
                    } else {
                        c.width = c.previousWidth + x;
                        x = 0;
                    }
                }
            }
        }
    } else if (dist > 0) { // stretch column
        x = dist;

        for (j = cell; j >= 0; j--) {
            c = cols[j];
            if (c.resizable) {
                if (x && c.maxWidth && (c.maxWidth - (c.previousWidth || 0) < x)) {
                    x -= c.maxWidth - (c.previousWidth || 0);
                    c.width = c.maxWidth;
                } else {
                    c.width = (c.previousWidth || 0) + x;
                    x = 0;
                    if (x == 0)
                        break;
                }
            }
        }

        if (forceFit) {
            x = -dist;
            for (j = cell + 1; j < cols.length; j++) {
                c = cols[j];
                if (c.resizable) {
                    actualMinWidth = Math.max(c.minWidth || 0, absoluteColMinWidth);
                    if (x && c.previousWidth + x < actualMinWidth) {
                        x += c.previousWidth - actualMinWidth;
                        c.width = actualMinWidth;

                    } else {
                        c.width = c.previousWidth + x;
                        x = 0;
                    }
                }
            }
        }
    }
}

function calcMinMaxPageXOnDragStart({ absoluteColMinWidth, cols, cell, forceFit, pageX, rtl }: {
    absoluteColMinWidth: number,
    cols: Column[],
    cell: number,
    forceFit: boolean,
    pageX: number,
    rtl?: boolean
}): { maxPageX: number; minPageX: number; } {
    let shrinkLeewayOnRight = null, stretchLeewayOnRight = null, j: number, c: Column;
    if (forceFit) {
        shrinkLeewayOnRight = 0;
        stretchLeewayOnRight = 0;
        // colums on right affect maxPageX/minPageX
        for (j = cell + 1; j < cols.length; j++) {
            c = cols[j];
            if (c.resizable) {
                if (stretchLeewayOnRight != null) {
                    if (c.maxWidth) {
                        stretchLeewayOnRight += c.maxWidth - c.previousWidth;
                    } else {
                        stretchLeewayOnRight = null;
                    }
                }
                shrinkLeewayOnRight += c.previousWidth - Math.max(c.minWidth || 0, absoluteColMinWidth);
            }
        }
    }
    let shrinkLeewayOnLeft = 0, stretchLeewayOnLeft = 0;
    for (j = 0; j <= cell; j++) {
        // columns on left only affect minPageX
        c = cols[j];
        if (c.resizable) {
            if (stretchLeewayOnLeft != null) {
                if (c.maxWidth) {
                    stretchLeewayOnLeft += c.maxWidth - c.previousWidth;
                } else {
                    stretchLeewayOnLeft = null;
                }
            }
            shrinkLeewayOnLeft += c.previousWidth - Math.max(c.minWidth || 0, absoluteColMinWidth);
        }
    }
    if (shrinkLeewayOnRight === null) {
        shrinkLeewayOnRight = 100000;
    }
    if (shrinkLeewayOnLeft === null) {
        shrinkLeewayOnLeft = 100000;
    }
    if (stretchLeewayOnRight === null) {
        stretchLeewayOnRight = 100000;
    }
    if (stretchLeewayOnLeft === null) {
        stretchLeewayOnLeft = 100000;
    }

    // RTL swaps the directional roles
    if (rtl) {
        return {
            maxPageX: pageX + Math.min(shrinkLeewayOnLeft, stretchLeewayOnRight),
            minPageX: pageX - Math.min(shrinkLeewayOnRight, stretchLeewayOnLeft)
        }
    } else {
        return {
            maxPageX: pageX + Math.min(shrinkLeewayOnRight, stretchLeewayOnLeft),
            minPageX: pageX - Math.min(shrinkLeewayOnLeft, stretchLeewayOnRight)
        }
    }
}
