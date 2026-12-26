import { invokeDisposingListeners } from "@serenity-is/domwise";

/**
 * Tests shallow array equality after sorting both inputs.
 * Used to compare selected-rows arrays ignoring order.
 * @param arr1 - First array.
 * @param arr2 - Second array.
 * @returns `true` when arrays contain the same numbers.
 */
export function simpleArrayEquals(arr1: number[], arr2: number[]): boolean {
    if (!Array.isArray(arr1) || !Array.isArray(arr2) || arr1.length !== arr2.length)
        return false;
    arr1 = arr1.slice().sort();
    arr2 = arr2.slice().sort();
    for (let i = 0; i < arr1.length; i++) {
        if (arr1[i] !== arr2[i])
            return false;
    }
    return true;
}

/**
 * Per-row DOM cache entry tracking row nodes and lazily populated cell nodes.
 */
export interface CachedRow {
    rowNodeS: HTMLElement,
    rowNodeC: HTMLElement,
    rowNodeE: HTMLElement,
    // ColSpans of rendered cells (by column idx).
    // Can also be used for checking whether a cell has been rendered.
    cellColSpans: number[],

    // Cell nodes (by column idx).  Lazy-populated by ensureCellNodesInRowsCache().
    cellNodesByColumnIdx: { [key: number]: HTMLElement },

    // Column indices of cell nodes that have been rendered, but not yet indexed in
    // cellNodesByColumnIdx.  These are in the same order as cell nodes added at the
    // end of the row.
    cellRenderQueue: number[];

    // Elements returned from formatters for cells in cellRenderQueue.
    cellRenderContent: (Element | DocumentFragment)[];

    // Whether the row has elements of a formatter or a post renderer, which are cleaned up when the row is removed.
    hasContentNodes?: boolean;
}

/**
 * Navigation result from {@link CellNavigator.navigate}.
 */
export interface GoToResult {
    row: number;
    cell: number;
    posX: number;
}

/**
 * Deferred cleanup entry for async post-rendered rows or cells.
 */
export interface PostProcessCleanupEntry {
    groupId: number,
    cellNode?: HTMLElement,
    columnIdx?: number,
    rowNodeS?: HTMLElement;
    rowNodeC?: HTMLElement;
    rowNodeE?: HTMLElement;
    rowIdx?: number;
}

/**
 * Attribute of an element that a formatter keeps and returns again for later drawings of its cell. The grid takes such
 * an element out of a cell before it cleans up the contents of the cell, so its owner has to dispose it.
 */
export const keepNodeAttribute = "data-slick-keep";

/**
 * Takes the elements that their formatter keeps, see {@link keepNodeAttribute}, out of a row or a cell.
 * @param node - Row or cell that is going to be removed or emptied.
 */
export function detachKeptNodes(node: HTMLElement): void {
    if (!node?.firstElementChild)
        return;
    const selector = `[${keepNodeAttribute}]`;
    const kept = Array.from(node.querySelectorAll(selector));
    // not the ones inside another one, e.g. of a grid in the details of a row
    kept.filter(x => !kept.some(y => y !== x && y.contains(x))).forEach(x => x.remove());
}

/**
 * The elements an event passed on its way up, from its target. A handler may have replaced the target meanwhile, so
 * they are taken from the event while it is dispatched.
 * @param e - DOM event, an event of the grid, or any object with a `target`.
 */
export function getEventPath(e: any): HTMLElement[] {
    const path = (e?.nativeEvent ?? e?.originalEvent ?? e)?.composedPath?.();
    if (path?.length)
        return path;
    const result: HTMLElement[] = [];
    for (let el = e?.target as HTMLElement; el; el = el.parentElement)
        result.push(el);
    return result;
}

/**
 * Default DOM remover that invokes `domwise` disposing listeners before `remove()`.
 * @param node - Element to remove.
 */
export const defaultRemoveNode = (node: HTMLElement): void => {
    if (!node)
        return;
    invokeDisposingListeners(node, { descendants: true });
    node.remove();
}

/**
 * Default container emptier that disposes descendants and clears `innerHTML`.
 * @param node - Element to empty.
 */
export const defaultEmptyNode = (node: HTMLElement): void => {
    if (!node)
        return;
    invokeDisposingListeners(node, { descendants: true, excludeSelf: true });
    node.innerHTML = "";
}

/**
 * jQuery-aware empty helper, which also cleans up the event handlers, data and widgets of jQuery in the node; falls
 * back to {@link defaultEmptyNode} when jQuery is unavailable.
 * @param node - Element to empty.
 */
export function defaultJQueryEmptyNode(this: { (node: HTMLElement): { empty: () => void }, fn: any }, node: HTMLElement): void {
    if (!node)
        return;
    if (typeof this === "function") {
        // jQuery only knows about these listeners when corelib tells it
        invokeDisposingListeners(node, { descendants: true, excludeSelf: true });
        this(node).empty();
    }
    else
        defaultEmptyNode(node);
}

/**
 * jQuery-aware remover, which also cleans up the event handlers, data and widgets of jQuery in the node; falls back to
 * {@link defaultRemoveNode} when jQuery is unavailable.
 * @param node - Element to remove.
 */
export function defaultJQueryRemoveNode(this: { (node: HTMLElement): { remove: () => void }, fn: any }, node: HTMLElement): void {
    if (!node)
        return;
    if (typeof this === "function") {
        invokeDisposingListeners(node, { descendants: true });
        this(node).remove();
    }
    else
        defaultRemoveNode(node);
}
