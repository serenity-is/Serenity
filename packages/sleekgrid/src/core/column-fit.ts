import type { Column } from "./column";
import type { ForceFitLimits, GridBreakpoint } from "./gridoptions";

/**
 * Widths in pixels of the breakpoint names that `ForceFitLimits.minGridWidth` accepts, the same as Bootstrap's.
 */
export const gridBreakpoints: Record<GridBreakpoint, number> = {
    sm: 576,
    md: 768,
    lg: 992,
    xl: 1200,
    xxl: 1400
};

/**
 * Returns the width of a column before fitting with `forceFitLimits`, or its width when it was not fitted
 * or its width changed since. Save this one when keeping column widths, so a fitted width does not become
 * the base of the next fitting.
 * @param column - The column.
 */
export function getColumnBaseWidth(column: Column): number {
    return column.baseWidth != null && column.fittedWidth === column.width ? column.baseWidth : column.width;
}

/**
 * Sets the width of a column so that fitting with `forceFitLimits` starts from it, also when the column had just that
 * width from the last fitting. A `fitWidth` that was measured before is dropped. Call `columnsResized` of the grid after setting the widths.
 * @param column - The column.
 * @param width - The width in pixels.
 * @param opt.fixed - Whether fitting keeps the width, like the one of a column the user resized, `false` by default.
 */
export function setColumnBaseWidth(column: Column, width: number, opt?: { fixed?: boolean }): void {
    column.width = column.baseWidth = column.fittedWidth = width;
    column.fitFixed = opt?.fixed ?? false;
    delete column.fitWidth;
}

/**
 * Returns the limits of fitting the columns that a `forceFitLimits` option gives, or `null` for none, when it is
 * `"none"` or empty, which fits the columns the classic way.
 * @param value - The `forceFitLimits` option of a grid.
 */
export function resolveForceFitLimits(value: ForceFitLimits | "none"): ForceFitLimits | null {
    return value == null || value === "none" || typeof value !== "object" ? null : value;
}

/**
 * Converts a `ForceFitLimits.minGridWidth` value to pixels. Unknown names and empty values give `0`.
 * @param value - A width in pixels or a breakpoint name.
 */
export function resolveMinGridWidth(value: number | GridBreakpoint): number {
    if (value == null)
        return 0;
    if (typeof value === "number")
        return value;
    return gridBreakpoints[value] ?? 0;
}
