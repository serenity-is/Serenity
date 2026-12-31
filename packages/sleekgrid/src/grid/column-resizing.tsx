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
    let resizingCell: number, dragged = false, pageX: number, minPageX: number, maxPageX: number;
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
        dragged ||= dist !== 0;
        // e.g. the mouse only moves vertically so far
        if (!dragged)
            return;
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
        // a click on the handle, e.g. one of a double click, does not change the width
        if (fitLimited && dragged) {
            const c = cols[resizingCell];
            c.baseWidth = c.fittedWidth = c.width;
            c.fitFixed = true;
        }
        // a click on the handle alone does not resize anything
        (dragged || invalidateAll) && colResized(invalidateAll, resizingCell);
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

        dragged = false;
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
        // with limits only the column itself changes
        if (cell < firstResizable || (forceFit && cell >= lastResizable) || (fitLimited && !cols[cell]?.resizable)) {
            return;
        }

        const handle = headerEl.appendChild(<div class="slick-resizable-handle" /> as HTMLElement);
        handle.addEventListener("mousedown", mouseDown, { signal: disposer.signal });
    });
}

/** Whether fitting may change the width of a column. */
function canFit(c: Column): boolean {
    return c.resizable && c.fit !== "manual";
}

/** The columns after one that change when it is resized, so the total stays: the ones that fitting may change, if there are any. */
function givingWay(cols: Column[], cell: number): (c: Column) => boolean {
    return cols.some((c, i) => i > cell && canFit(c)) ? canFit : c => c.resizable;
}

/**
 * Auto-distributes column widths to fit the available viewport width.
 * Shrinks then grows resizable columns respecting `minWidth`/`maxWidth`, except the ones whose `fit` is `"manual"`.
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
        if (canFit(c)) {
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
            if (!canFit(c) || width <= c.minWidth || width <= absoluteColMinWidth) {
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

            if (!canFit(c) || maxWidth <= currentWidth) {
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
 * (`fitFixed`), whose `fit` is `"manual"` or that are `pinned` keep their widths. The others change in turns, each
 * between its floor and its cap:
 * - To shrink, the widest of the flexible columns give way first, down to a common width, so short ones stay as they
 *   are while longer ones have room to give. Then the ones with an `explicitWidth` do the same, and then the rigid ones.
 * - To grow, the flexible columns grow in proportion to their base widths, and then the rigid ones do.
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
    const fit = opt?.fit ?? true;
    let total = 0;

    const items = cols.map((c, i) => {
        if (c.baseWidth == null || c.fittedWidth !== c.width) {
            c.baseWidth = c.width;
            c.fitFixed = false;
        }

        const pinned = i === opt?.pinned;
        const item = toFitItem(c, limits, absoluteColMinWidth, !fit || !canFit(c) || c.fitFixed || pinned,
            pinned ? c.width : c.baseWidth);
        total += item.width;
        return item;
    });

    if (fit && total > availWidth) {
        for (let turn = 0; turn <= 2 && total > availWidth; turn++)
            total -= shrinkFitItems(items.filter(x => x.shrinkTurn === turn), total - availWidth);
    }
    else if (fit) {
        for (let turn = 0; turn <= 1 && total < availWidth; turn++)
            total += growFitItems(items.filter(x => x.growTurn === turn), availWidth - total);
    }

    let reRender = false;
    cols.forEach((c, i) => {
        if (c.rerenderOnResize && c.width != items[i].width) {
            reRender = true;
        }
        c.width = c.fittedWidth = items[i].width;
    });

    return reRender;
}

/** A column while the columns are fit with limits. */
interface FitItem {
    /** Width that fitting starts from. */
    base: number;
    /** Floor of the width. */
    min: number;
    /** Cap of the width. */
    max: number;
    width: number;
    /** 0 for the flexible columns, 1 for the ones whose width is set in code, and 2 for the rigid ones. */
    shrinkTurn: number;
    /** 0 for the flexible columns and 1 for the rigid ones. */
    growTurn: number;
}

/** Rounds a width, except when it is a whole one but for the error of the calculation, e.g. 1.15 * 100. */
function wholeWidth(width: number, round: (x: number) => number): number {
    const nearest = Math.round(width);
    return Math.abs(width - nearest) < 1e-6 ? nearest : round(width);
}

function toFitItem(c: Column, limits: ForceFitLimits, absoluteColMinWidth: number, keep: boolean, base: number): FitItem {
    if (keep)
        return { base, min: base, max: base, width: base, shrinkTurn: 0, growTurn: 0 };

    const rigid = c.fit === "rigid";
    const explicit = c.fit !== "flexible" && c.explicitWidth != null && c.explicitWidth === c.baseWidth;
    const colMin = columnMinWidth(c, absoluteColMinWidth);
    const colMax = columnMaxWidth(c);
    // the ratios of the column are the ones of the width that is set with them, also when it was auto sized since then, and not
    // of the one that its contents need
    const own = Math.max(colMin, Math.min(colMax, c.explicitWidth ?? base));
    if (rigid)
        base = Math.max(base, Math.min(c.fitWidth ?? 0, c.maxFitRatio != null ? wholeWidth(c.maxFitRatio * own, Math.floor) : Infinity));
    // whole pixels, as a fraction can't be shared with the others
    base = Math.max(colMin, Math.min(colMax, Math.floor(base)));

    // the limits that are set for the column itself win over the ones of the grid, and it is kept between its minimum and
    // maximum widths below, also when it has a ratio
    let floor: number;
    if (c.minFitRatio != null)
        floor = c.minFitRatio * own;
    else if (c.minWidthSet)
        floor = colMin;
    else if (rigid && c.minFitWidth == null)
        floor = base;
    else {
        const ratio = (explicit ? limits.minExplicitRatio : null) ?? limits.minRatio ?? 0;
        floor = Math.max(ratio * base, limits.minWidth ?? 0);
    }

    let cap: number;
    if (c.maxFitRatio != null)
        cap = c.maxFitRatio * own;
    else if (colMax !== Infinity)
        cap = colMax;
    else {
        const ratio = (rigid ? limits.maxRigidRatio : null) ?? limits.maxRatio ?? Infinity;
        cap = Math.min(ratio * base, limits.maxWidth ?? Infinity);
    }

    return {
        base,
        min: Math.max(colMin, Math.min(base, wholeWidth(Math.max(floor, c.minFitWidth ?? 0), Math.ceil))),
        max: Math.min(colMax, Math.max(base, wholeWidth(cap, Math.floor))),
        width: base,
        shrinkTurn: rigid ? 2 : explicit ? 1 : 0,
        growTurn: rigid ? 1 : 0
    };
}

/** Shrinks the widest ones down to a common width, each to its floor at most, and returns how much they shrank. */
function shrinkFitItems(items: FitItem[], need: number): number {
    const sum = () => items.reduce((total, x) => total + x.width, 0);
    const before = sum();
    const shrinkTo = (level: number) => {
        for (const x of items)
            x.width = Math.max(x.min, Math.min(x.base, level));
        return before - sum();
    };

    // the largest whole width that is narrow enough
    let low = 0, high = Math.ceil(Math.max(0, ...items.map(x => x.base)));
    while (low < high) {
        const level = Math.ceil((low + high) / 2);
        if (shrinkTo(level) >= need)
            low = level;
        else
            high = level - 1;
    }

    let shrunk = shrinkTo(low);
    // some pixels more than needed, when they can't be shared equally
    for (const x of items) {
        if (shrunk - need < 1)
            break;
        if (x.width === low && x.width + 1 <= x.base) {
            x.width++;
            shrunk--;
        }
    }

    return shrunk;
}

/** Grows them in proportion to their base widths, each to its cap at most, and returns how much they grew. */
function growFitItems(items: FitItem[], room: number): number {
    const before = items.reduce((total, x) => total + x.width, 0);
    // a column that reaches its cap leaves the rest to the others
    let active = items.filter(x => x.max > x.base && x.base > 0);
    let left = room + active.reduce((total, x) => total + x.base, 0);

    while (active.length) {
        const factor = left / active.reduce((total, x) => total + x.base, 0);
        const capped = active.filter(x => x.base * factor >= x.max);
        if (!capped.length) {
            for (const x of active)
                x.width = Math.floor(x.base * factor);
            break;
        }
        for (const x of capped) {
            x.width = x.max;
            left -= x.max;
        }
        active = active.filter(x => capped.indexOf(x) < 0);
    }

    let grown = items.reduce((total, x) => total + x.width, 0) - before;
    for (const x of active) {
        if (grown >= room)
            break;
        if (x.width < x.max) {
            x.width++;
            grown++;
        }
    }

    return grown;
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
            const givesWay = givingWay(cols, cell);
            x = -dist;
            for (j = cell + 1; j < cols.length; j++) {
                c = cols[j];
                if (givesWay(c)) {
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
            const givesWay = givingWay(cols, cell);
            x = -dist;
            for (j = cell + 1; j < cols.length; j++) {
                c = cols[j];
                if (givesWay(c)) {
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
        const givesWay = givingWay(cols, cell);
        // colums on right affect maxPageX/minPageX
        for (j = cell + 1; j < cols.length; j++) {
            c = cols[j];
            if (givesWay(c)) {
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
