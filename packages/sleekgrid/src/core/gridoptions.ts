import { type LayoutEngine } from "../layouts/layout-engine";
import { type Column } from "./column";
import { GlobalEditorLock, type EditCommand, type EditorFactory, type EditorLock } from "./editing";
import { defaultColumnFormat, type ColumnFormat, type CompatFormatter, type FormatterContext, type FormatterFactory, type FormatterResult } from "./formatting";
import { type IGroupTotals } from "./group";
import type { ISleekGrid } from "./isleekgrid";

/**
 * Bootstrap-like breakpoint names that `ForceFitLimits.minGridWidth` accepts in place of a width in pixels.
 */
export type GridBreakpoint = "sm" | "md" | "lg" | "xl" | "xxl";

/**
 * Bounds for fitting columns with `forceFitColumns`. All of them are optional. A column with a `maxWidth`, or a
 * `minWidth` that is set in code (`Column.minWidthSet`), uses it instead of these limits. The widths are pixels on the
 * screen, so a `DataGrid` does not apply its column width scale to them, unlike to the ones of the columns.
 */
export interface ForceFitLimits {
    /**
     * A column shrinks at most to this ratio of its base width, e.g. `0.6` for 60%, `1` for never shrinking.
     */
    minRatio?: number;

    /**
     * A column whose width is set in code (`Column.explicitWidth`) shrinks at most to this ratio of it, after the other
     * columns reach their floors. Defaults to `minRatio`.
     */
    minExplicitRatio?: number;

    /**
     * A column shrinks at most to this width in pixels. Together with `minRatio`, the larger floor wins.
     * A column narrower than this does not grow to reach it.
     */
    minWidth?: number;

    /**
     * A column grows at most to this ratio of its base width, e.g. `2` for twice its width, `1` for never growing.
     */
    maxRatio?: number;

    /**
     * A `"rigid"` column, see `Column.fit`, grows at most to this ratio of its base width, after the other columns reach
     * their caps. Defaults to `maxRatio`.
     */
    maxRigidRatio?: number;

    /**
     * A column grows at most to this width in pixels. Together with `maxRatio`, the smaller cap wins.
     * A column wider than this does not shrink to reach it.
     */
    maxWidth?: number;

    /**
     * The columns fit only while the grid is at least this wide, a width in pixels or a breakpoint name,
     * `"sm"` (576), `"md"` (768), `"lg"` (992), `"xl"` (1200) or `"xxl"` (1400). Below it the columns keep
     * their base widths and the grid scrolls. It is the width of the grid itself, not of the window.
     */
    minGridWidth?: number | GridBreakpoint;
}

/**
 * Configuration options for the SleekGrid component.
 *
 * @template TItem - The type of items in the grid.
 */
export interface GridOptions<TItem = any> {
    /**
     * CSS class applied to newly added rows for custom styling. Default is `"new-row"`.
     */
    addNewRowCssClass?: string;

    /**
     * Defaults to `false`. If `true`, a horizontal scrollbar is always visible regardless of content width.
     */
    alwaysAllowHorizontalScroll?: boolean;

    /**
     * Defaults to `false`. If `true`, a vertical scrollbar is always visible, useful for fixed-height grids or menus.
     */
    alwaysShowVerticalScroll?: boolean;

    /**
     * Defaults to `true`. Whether the vertical scrollbar is shown at the far end of the grid, after the columns that are
     * pinned to the end, instead of between them and the scrolling columns. The pane of the pinned columns then has the
     * scrollbar, and the main pane reaches under it, so that its own scrollbar is covered. It only applies to a grid that
     * has columns pinned to the end, and not to one with `autoHeight`. The container of the grid gets the `sg-vbar-end`
     * class while it applies.
     */
    endPaneScrollbar?: boolean;

    /**
     * Defaults to `false`. Experimental: whether the body panes of the grid, the ones of the pinned columns and the
     * main one, are inside one element that scrolls them vertically, `div.sg-body-scroller`, so that the browser
     * moves them together, instead of the pinned panes following the main one with a script, a frame late. The
     * main pane then only scrolls horizontally, with its own scrollbar hidden, and a scrollbar under the scroller,
     * `div.sg-hbar`, as wide as the main pane, scrolls it. The vertical scrollbar is at the far end of the grid, so
     * `endPaneScrollbar` does not apply. The container gets the `sg-body-scroll` class, and `sg-hscroll` while the
     * horizontal scrollbar is shown. It is read when the grid is created.
     */
    bodyScroller?: boolean;

    /**
     * Defaults to `true`. Whether the rows fill the width of the main pane when the columns are narrower than it, with an
     * empty `slick-cell sg-fill` cell after the last column, so that the lines, the stripes and the fills of the rows reach
     * the columns that are pinned to the end, or the end of the grid. The container gets the `sg-fill-rows` class.
     */
    fillRows?: boolean;

    /**
     * Defaults to `100`. Delay in milliseconds before asynchronous loading of editors.
     */
    asyncEditorLoadDelay?: number;

    /**
     * Defaults to `false`. If `true`, editors are loaded asynchronously, reducing initial rendering load.
     */
    asyncEditorLoading?: boolean;

    /**
     * Defaults to `40`. Delay in milliseconds before cleaning up post-rendered elements.
     */
    asyncPostCleanupDelay?: number;

    /**
     * Defaults to `-1` which means immediate execution. Delay in milliseconds before starting asynchronous post-rendering.
     */
    asyncPostRenderDelay?: number;

    /**
     * Defaults to `true`. If `true`, automatically opens the cell editor when a cell gains focus.
     */
    autoEdit?: boolean;

    /**
     * Defaults to `false`. If `true`, automatically adjusts the grid's height to fit the entire content without scrolling.
     */
    autoHeight?: boolean;

    /**
     * CSS class applied to cells with a flashing effect. Default is `"flashing"`.
     */
    cellFlashingCssClass?: string;

    /**
     * Function to handle clearing a DOM node, used for custom cleanup logic. Default is `null`.
     */
    emptyNode?: (node: Element) => void;

    /**
     * Array of column definitions for the grid.
     */
    columns?: Column<TItem>[];

    /**
     * @deprecated Use showGroupingPanel option instead.
     */
    createPreHeaderPanel?: boolean;

    /**
     * Function to extract column values from data items, used for custom copy buffer operations. Default is `null`.
     */
    dataItemColumnValueExtractor?: (item: TItem, column: Column<TItem>) => void;

    /**
     * Defaults to `80`. Default width of columns in pixels.
     */
    defaultColumnWidth?: number;

    /**
     * Default formatting options for columns. Default is `defaultColumnFormat`.
     */
    defaultFormat?: ColumnFormat<TItem>;

    /**
     * Default formatter function for cells.
     */
    defaultFormatter?: CompatFormatter<TItem>;

    /**
     * Defaults to `false`. If `true`, cells can be edited inline.
     */
    editable?: boolean;

    /**
     * Function to handle edit commands, useful for implementing custom undo support. Default is `null`.
     */
    editCommandHandler?: (item: TItem, column: Column<TItem>, command: EditCommand) => void;

    /**
     * Defaults to `false`. If `true`, enables navigation between cells using left and right arrow keys within the editor.
     */
    editorCellNavOnLRKeys?: boolean;

    /**
     * Factory function for creating custom editors. Default is `null`.
     */
    editorFactory?: EditorFactory;

    /**
     * Global editor lock instance, used for managing concurrent editor access. Default is `GlobalEditorLock`.
     */
    editorLock?: EditorLock;

    /**
     * Defaults to `false`. If `true`, enables the ability to add new rows to the grid.
     */
    enableAddRow?: boolean;

    /**
     * Defaults to `false`. If `true`, enables asynchronous post-rendering.
     */
    enableAsyncPostRender?: boolean;

    /**
     * Defaults to `false`. If `true`, enables cleanup after asynchronous post-rendering.
     */
    enableAsyncPostRenderCleanup?: boolean;

    /**
     * Defaults to `true`. If `true`, enables cell navigation with arrow keys: the grid has an active cell, the
     * cursor, which the arrow keys, Tab, Home and End move between the cells.
     *
     * `"row"` makes the cursor a row instead, e.g. for a list whose rows open a dialog: Up, Down, Page Up,
     * Page Down, Home and End move it between the rows, Left and Right scroll the columns, and Tab leaves the
     * grid. The grid still has an active cell, on the row of the cursor, so the active cell API, its events and
     * a selection model that follows it work the same, but its cell is not marked; the row is, through the
     * `slick-row-navigation` class of the container, which this value sets.
     */
    enableCellNavigation?: boolean | "row";

    /**
     * Defaults to `false`. If `true`, allows selection of cell ranges.
     */
    enableCellRangeSelection?: boolean;

    /**
     * Defaults to `true`. If `true`, enables column reordering.
     */
    enableColumnReorder?: boolean;

    /**
     * Allow returning raw HTML strings from formatters and use `innerHTML` to render them. Defaults to `false` for tighter security.
     * It is recommended to leave this as `false` for better security and to avoid XSS vulnerabilities. In that case, formatters should return plain text or DOM elements.
     */
    enableHtmlRendering?: boolean;

    /**
     * Defaults to `false`. If `true`, enables row reordering.
     */
    enableRowReordering?: boolean;

    /**
     * Defaults to `true`. If `true`, enables navigation between cells using the Tab key.
     */
    enableTabKeyNavigation?: boolean;

    /**
     * Defaults to `false`. If `true`, enables text selection within cells.
     */
    enableTextSelectionOnCells?: boolean;

    /**
     * Defaults to `false`. If `true`, requires explicit initialization of the grid.
     */
    explicitInitialization?: boolean;

    /**
     * Defaults to null which means the footer row height is calculated based on CSS rules.
     */
    footerRowHeight?: number;

    /**
     * Defaults to `false`. If `true`, forces columns to fit the grid width.
     * Set `forceFitLimits` to bound how much the columns may shrink or grow while fitting.
     */
    forceFitColumns?: boolean;

    /**
     * Defaults to `null`, which, like `"none"`, fits the columns the classic way: they shrink down to their minimum
     * width and grow without limit, and the fitted widths replace the widths of the columns. Use `"none"` in a grid
     * that must be exactly as wide as its place, e.g. an editor in a dialog, to fit the classic way even when the
     * application sets limits for all grids with `gridDefaults.forceFitLimits`.
     *
     * When set, fitting with `forceFitColumns` starts each time from the base width of every column, the width
     * the column had before fitting, and keeps each column between the floor and the cap these limits give.
     * The widest columns shrink first, and `Column.fit` tells which columns shrink or grow before the others.
     * When all columns reach their floor the grid scrolls, and when all reach their cap the space after the
     * last column stays empty. A column the user resizes keeps that width, and the other columns fit around it.
     */
    forceFitLimits?: ForceFitLimits | "none";

    /**
     * Defaults to `false`. If `true`, synchronizes scrolling between the grid and its container.
     */
    forceSyncScrolling?: boolean;

    /**
     * Defaults to `250`. Interval in milliseconds for synchronizing scrolling when `forceSyncScrolling` is enabled.
     */
    forceSyncScrollInterval?: number;

    /**
     * Factory function for creating custom formatters. Default is `null`.
     */
    formatterFactory?: FormatterFactory;

    /**
     * Defaults to `false`. If `true`, requests frozen rows at the bottom edge of the grid.
     * Layouts without bottom-frozen row support leave `frozenRows` unfrozen.
     */
    frozenBottom?: boolean | number;

    /**
     * Defaults to `undefined`. If specified, freezes the given number of columns on the left edge of the grid.
     * Prefer setting column.frozen = 'true' for individual columns as this is only for compatibility.
     */
    frozenColumns?: number;

    /**
     * Defaults to `undefined`. If specified, freezes the given number of rows at the top, or at the
     * bottom when `frozenBottom` is `true` and the layout supports bottom-frozen rows. Otherwise,
     * those rows are left unfrozen when `frozenBottom` is `true`.
     */
    frozenRows?: number;

    /**
     * Defaults to `false`. If `true`, makes rows take the full width of the grid.
     */
    fullWidthRows?: boolean;

    /**
     * Defaults to `false`. If `true`, shows the grouping panel for grouping columns.
     */
    groupingPanel?: boolean;

    /**
     * Defaults to null, e.g. calculated based on CSS. Height of the grouping panel in pixels.
     */
    groupingPanelHeight?: number;

    /**
     * Function to format group totals for display in the grouping panel.
     */
    groupTotalsFormat?: (ctx: FormatterContext<IGroupTotals<TItem>>) => FormatterResult;

    /**
     * Function to format group totals for display in the grouping panel.
     * @deprecated Use `groupTotalsFormat` with `FormatterContext<IGroupTotals>` signature instead.
     */
    groupTotalsFormatter?: (totals?: IGroupTotals<TItem>, column?: Column<TItem>, grid?: ISleekGrid) => string;

    /**
     * Defaults to null, e.g. calculated based on CSS. Height of the header row in pixels.
     */
    headerRowHeight?: number;

    /**
     * jQuery object for compatibility or custom integration purposes. Default is `undefined` unless jQuery is available in the global object (e.g. window).
     */
    jQuery?: { ready: any, fn: any };

    /**
     * Defaults to `false`. If `true`, leaves space for new rows in the DOM visible buffer.
     */
    leaveSpaceForNewRows?: boolean;

    /**
     * Layout engine for custom grid layouts. Default is `BasicLayout`. Use FrozenLayout to enable frozen columns / rows.
     */
    layoutEngine?: LayoutEngine | (() => LayoutEngine);

    /**
     * Defaults to `3`. Minimum number of rows to keep in the buffer.
     */
    minBuffer?: number;

    /**
     * Defaults to `false`. If `true`, allows sorting by multiple columns simultaneously.
     */
    multiColumnSort?: boolean;

    /**
     * Defaults to `true`. If `true`, enables multiple cell selection.
     */
    multiSelect?: boolean;

    /**
     * @deprecated Use groupingPanelHeight option instead.
     */
    preHeaderPanelHeight?: number;

    /**
     * Defaults to `false`. If `true`, renders all cells (row columns) in the viewport, at the cost of higher memory usage and reduced performance.
     */
    renderAllCells?: boolean;

    /**
     * The most rows that the grid draws all of while the page is printed, so that the printout has them all and not only
     * the ones in the viewport, e.g. the rows of the current page of a pager. A grid with more rows, or with rows that are
     * not loaded yet, e.g. of a virtual scroll view, prints the ones that it shows. Default is `1000`, and `0` turns it
     * off. The print styles of the theme let the viewport grow to the rows while printing, see the `sg-printing` class
     * that the container has then.
     */
    printRowLimit?: number;

    /**
     * Defaults to `false`. If `true`, renders all rows in the viewport, at the cost of higher memory usage and reduced performance.
     * When both renderAllCells and renderAllRows are true, all cells in the grid are rendered (e.g. virtualization is disabled),
     * which can be very slow for large datasets, but may be desired to keep all rows and cells in the DOM for accessibility purposes,
     * proper tabbing and screen reader support.
     */
    renderAllRows?: boolean;

    /**
     * Function to handle removing a DOM node, used for custom cleanup logic. Default is `null` or jQuery.remove if available.
     */
    removeNode?: (node: Element) => void;

    /**
     * Defaults to `30`. Height of rows in pixels.
     */
    rowHeight?: number;

    /**
     * Default is based on document element's (`<html/>`) `dir` property.. If `true`, enables right-to-left text direction.
     */
    rtl?: boolean;

    /**
     * Optional function for sanitizing HTML strings to avoid XSS attacks.
     * Default is `DOMPurify.sanitize` if available globally, otherwise falls back to `basicDOMSanitizer`.
     */
    sanitizer?: (dirtyHtml: string) => string;

    /**
     * CSS class applied to selected cells. Default is `"selected"`.
     */
    selectedCellCssClass?: string;

    /**
     * Defaults to `true`. If `true`, shows cell selection indicators.
     */
    showCellSelection?: boolean;

    /**
     * Defaults to `false`. If `true`, the row of the active cell is highlighted as well as the cell, e.g.
     * for a grid that is edited a row at a time, where the row that has the cursor is the one being edited.
     * It only shows when a style tells what the highlight is, e.g. through the `slick-highlight-active-row`
     * class of the container, which this option sets.
     */
    highlightActiveRow?: boolean;

    /**
     * Defaults to `true`. If `true`, displays the column header.
     */
    showColumnHeader?: boolean;

    /**
     * Defaults to `false`. If `true`, displays the footer row.
     */
    showFooterRow?: boolean;

    /**
     * Defaults to `false`. If `true`, displays the grouping panel.
     */
    showGroupingPanel?: boolean;

    /**
     * Defaults to `false`. If `true`, displays the header row.
     */
    showHeaderRow?: boolean;

    /**
     * @deprecated Use showGroupingPanel option instead.
     */
    showPreHeaderPanel?: boolean;

    /**
     * Defaults to `false`. If `true`, displays the post-header panel for additional controls or information.
     */
    showTopPanel?: boolean;

    /**
     * Defaults to `false`. If `true`, suppresses the activation of cells when they contain an editor and are clicked.
     */
    suppressActiveCellChangeOnEdit?: boolean;

    /**
     * Nonce value for CSP (Content Security Policy) when `useCssVars` is `false`. Applied to the dynamically
     * created `<style>` element to allow inline CSS injection without violating CSP rules.
     * If not provided, the grid will attempt to detect a nonce from a meta element with `csp-nonce` name or from existing `<style>` or `<script>` elements on the page.
     */
    styleNonce?: string;

    /**
     * Defaults to `false`. If `true`, synchronizes column resizing with cell resizing.
     */
    syncColumnCellResize?: boolean;

    /**
     * Defaults to null which means the top panel height is calculated based on CSS rules.
     */
    topPanelHeight?: number;

    /**
     * @deprecated This option has no effect.
     */
    useLegacyUI?: boolean;

    /**
     * Defaults to `true` which is equivalent to 100. If `true`, uses CSS variables for styling (for up to 100 cols).
     * If set to a number, enables CSS variables only if column count is less than or equal to that number.
     * This is dependent on the stylesheet which only supports up to 100 columns by default.
     * But if you defined your own stylesheet with more columns, you can set this to a higher number.
     *
     * If set to `false`, uses a dynamic `<style>` element (with optional `styleNonce` for CSP) to inject CSS rules
     * for positioning, avoiding inline styles entirely.
     *
     */
    useCssVars?: boolean | number;

    /**
     * CSS class applied to the viewport container. Default is `undefined`.
     */
    viewportClass?: string;

}

export const gridDefaults: GridOptions = {
    addNewRowCssClass: "new-row",
    alwaysAllowHorizontalScroll: false,
    alwaysShowVerticalScroll: false,
    endPaneScrollbar: true,
    bodyScroller: false,
    fillRows: true,
    asyncEditorLoadDelay: 100,
    asyncEditorLoading: false,
    asyncPostCleanupDelay: 40,
    asyncPostRenderDelay: -1,
    autoEdit: true,
    autoHeight: false,
    cellFlashingCssClass: "flashing",
    printRowLimit: 1000,
    dataItemColumnValueExtractor: null,
    defaultColumnWidth: 80,
    defaultFormat: defaultColumnFormat,
    editable: false,
    editorFactory: null,
    editorLock: GlobalEditorLock,
    enableAddRow: false,
    enableAsyncPostRender: false,
    enableAsyncPostRenderCleanup: false,
    enableCellNavigation: true,
    enableColumnReorder: true,
    enableHtmlRendering: false,
    enableTabKeyNavigation: true,
    enableTextSelectionOnCells: false,
    explicitInitialization: false,
    footerRowHeight: null,
    forceFitColumns: false,
    forceFitLimits: null,
    forceSyncScrolling: false,
    forceSyncScrollInterval: 250,
    formatterFactory: null,
    fullWidthRows: false,
    groupingPanel: false,
    groupingPanelHeight: null,
    headerRowHeight: null,
    leaveSpaceForNewRows: false,
    minBuffer: 3,
    multiColumnSort: false,
    multiSelect: true,
    renderAllCells: false,
    rowHeight: 30,
    selectedCellCssClass: "selected",
    showCellSelection: true,
    highlightActiveRow: false,
    showColumnHeader: true,
    showFooterRow: false,
    showGroupingPanel: true,
    showHeaderRow: false,
    showTopPanel: false,
    suppressActiveCellChangeOnEdit: false,
    topPanelHeight: null,
    useCssVars: true
}
