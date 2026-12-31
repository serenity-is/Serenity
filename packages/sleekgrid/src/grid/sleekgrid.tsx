import { bindThis, currentLifecycleRoot, observeSignal } from "@serenity-is/domwise";
import { preClickClassName } from "../core/base";
import { CellRange } from "../core/cellrange";
import { columnDefaults, initColumnProps, type Column, type ColumnMetadata, type ColumnSort, type ItemMetadata } from "../core/column";
import { resolveForceFitLimits, resolveMinGridWidth } from "../core/column-fit";
import { Draggable, type DragItem, type DragPosition } from "../core/draggable";
import type { EditCommand, EditController, Editor, EditorClass, EditorFactory, Position, RowCell } from "../core/editing";
import { EditorLock } from "../core/editing";
import { EventEmitter, type EventData } from "../core/event";
import type { ArgsAddNewRow, ArgsCell, ArgsCellChange, ArgsCellEdit, ArgsColumn, ArgsColumnNode, ArgsCssStyle, ArgsDrag, ArgsEditorDestroy, ArgsGrid, ArgsHeaderGroupNode, ArgsScroll, ArgsSelectedRowsChange, ArgsSort, ArgsValidationError } from "../core/eventargs";
import { applyFormatterResultToCellNode, convertCompatFormatter, defaultColumnFormat, formatterContext, type CellStylesHash, type ColumnFormat, type FormatterContext, type FormatterResult } from "../core/formatting";
import type { GridPlugin } from "../core/grid-plugin";
import type { GridSignals } from "../core/grid-signals";
import type { IGroupItemMetadataProvider } from "../core/group";
import { gridDefaults, type ForceFitLimits, type GridOptions } from "../core/gridoptions";
import type { IGroupTotals } from "../core/group";
import { type IDataView } from "../core/idataview";
import type { GridLayoutInfo, ISleekGrid } from "../core/isleekgrid";
import type { SelectionModel } from "../core/selection-model";
import { addCssClass, parsePx, removeCssClass } from "../core/util";
import type { ViewportInfo } from "../core/viewportinfo";
import type { ViewRange } from "../core/viewrange";
import { BasicLayout } from "../layouts/basic-layout";
import type { LayoutEngine } from "../layouts/layout-engine";
import { createGridSignalsAndRefs, disposeBandRefs, forEachBand, getAllCanvasNodes, getAllHScrollContainers, getAllViewportNodes, getAllVScrollContainers, mapBands, type GridBandRefs, type GridLayoutRefs } from "../layouts/layout-refs";
import { CellNavigator } from "./cellnavigator";
import { autosizeColumns, fitColumnsWithLimits, setupColumnResize } from "./column-resizing";
import { columnSortHandler, sortToDesiredOrderAndKeepRest } from "./column-sorting";
import { addListener, removeListener, triggerGridEvent } from "./event-utils";
import { getHeaderGroupDepth, getHeaderGroupSpans } from "./header-groups";
import { defaultEmptyNode, defaultJQueryEmptyNode, defaultJQueryRemoveNode, defaultRemoveNode, detachKeptNodes, getEventPath, PostProcessCleanupEntry, type CachedRow } from "./internal";
import type { RowCellRenderArgs } from "./render-args";
import { renderCell } from "./render-cell";
import { renderRow } from "./render-row";
import { absBox, applyColumnWidths, applyLegacyHeightOptions, createCssRules, findStylesheetByUID, getInnerWidth, getMaxSupportedCssHeight, getScrollBarDimensions, setStyleProp } from "./style-utils";

/**
 * Main virtualized grid implementation. Handles viewport layout, column
 * sizing, keyboard/cell navigation, editing, selection, and async post rendering.
 * Implements {@link ISleekGrid}.
 * @template TItem - Data item type.
 */
export class SleekGrid<TItem = any> implements ISleekGrid<TItem> {
    declare private _absoluteColMinWidth: number;
    declare private _activeCanvasNode: HTMLElement;
    declare private _activeCell: number;
    declare private _activeCellNode: HTMLElement;
    declare private _activePosX: number;
    declare private _activeRow: number;
    /** The row under the mouse, whose row nodes in all the panes have the "hover" class, or null. */
    private _hoverRow: number = null;
    declare private _activeViewportNode: HTMLElement;
    private _cellCssClasses: Record<string, CellStylesHash> = {};
    private _cellHeightDiff: number = 0;
    private _cellWidthDiff: number = 0;
    declare private _cellNavigator: CellNavigator;
    declare private _colById: { [key: string]: number };
    declare private _colDefaults: Partial<Column>;
    private _colLeft: number[] = [];
    private _colRight: number[] = [];
    declare private _cols: Column<TItem>[];
    declare private _cssColRulesL: Record<number, CSSStyleRule>;
    declare private _cssColRulesR: Record<number, CSSStyleRule>;
    declare private _cssVarRules: CSSStyleRule;
    declare private _columnSortHandler: (e: MouseEvent) => void;
    declare private _currentEditor: Editor;
    declare private _data: IDataView<TItem> | TItem[];
    declare private _draggableInstance: { destroy: () => void };

    declare private _editController: EditController;
    declare private _emptyNode: (node: Element) => void;
    private _headerColumnWidthDiff: number = 0;
    /** The header cells of the groups of the columns, with the indexes of the columns under them. */
    private _headerGroupCells: { node: HTMLElement, first: number, last: number }[] = [];
    declare private _hEditorLoader: number;
    declare private _hPostRender: number;
    declare private _hPostRenderCleanup: number;
    declare private _hRender: number;
    /** The element that scrolls the body panes vertically, see the `bodyScroller` option. */
    declare private _bodyScroller: HTMLElement;
    /** The horizontal scrollbar under the body scroller, which scrolls the main pane. */
    declare private _hbar: HTMLElement;
    /** The position the grid last gave that scrollbar, or the user scrolled it to, see {@link handleHBarScroll}. */
    private _hbarLeft: number = 0;
    /** The position the grid last gave the elements that follow the main pane horizontally, e.g. the footer row. */
    private _hSyncLeft: number = 0;
    private _ignoreScrollUntil: number = 0;
    declare private _allCols: Column<TItem>[];
    declare private _allColsById: { [key: string]: number };
    declare private _initialized: boolean;
    declare private _jQuery: any;
    declare private _jumpinessCoefficient: number;
    declare private _maxCssHeight: number;
    declare private _lastRenderTime: number;
    declare private _layout: LayoutEngine;
    /** Above zero while the columns are being changed, as the change itself takes care of the pinned columns */
    private _changingColumns: number = 0;
    private _pinnedColsChanged: boolean = false;
    declare private _numberOfPages: number;
    /** Whether the canvas is being resized for the auto height, after the row count changed, see updateRowCount. */
    declare private _autoHeightResizing: boolean;
    declare private _keepEdit: boolean;
    /** Whether fitting changed the width of a `rerenderOnResize` column, and the rows are not rendered for it yet. */
    declare private _fitReRender: boolean;
    declare private _on: OmitThisParameter<typeof addListener>;
    /** The render options that the grid had before it drew all its rows for printing, see the printRowLimit option. */
    declare private _printRestore: { renderAllRows: boolean, renderAllCells: boolean } | null;
    declare private _off: OmitThisParameter<typeof removeListener>;
    declare private _options: GridOptions<TItem>;
    declare private _signals: GridSignals;
    private _signalsDisposers: (() => void)[] = [];
    private _page: number = 0;
    declare private _pageHeight: number;
    private _pageOffset: number = 0;
    private _pagingActive: boolean = false;
    private _pagingIsLastPage: boolean = false;
    private _plugins: GridPlugin[] = [];
    declare private _postCleanupActive: boolean;
    private _postProcessCleanupQueue: PostProcessCleanupEntry[] = [];
    private _postProcessedRows: { [row: number]: { [cell: number]: string } } = Object.create(null);
    declare private _postProcessFromRow: number;
    private _postProcessGroupId: number = 0;
    declare private _postProcessToRow: number;
    declare private _postRenderActive: boolean;
    private _refs: GridLayoutRefs;
    private _mapBands: <T>(fn: (band: GridBandRefs) => T) => T[];
    private _forEachBand: (fn: (band: GridBandRefs) => void) => void;
    declare private _removeNode: (node: Element) => void;
    private _rowsCache: { [key: number]: CachedRow } = Object.create(null);
    declare private _scrollDims: { width: number, height: number };
    private _scrollLeft: number = 0;
    private _scrollLeftPrev: number = 0;
    private _scrollLeftRendered: number = 0;
    private _scrollTop: number = 0;
    private _scrollTopPrev: number = 0;
    private _scrollTopRendered: number = 0;
    private _selectedRows: number[] = [];
    declare private _selectionModel: SelectionModel;
    declare private _serializedEditorValue: any;
    private _sortColumns: ColumnSort[] = [];
    declare private _styleNode: HTMLStyleElement;
    declare private _stylesheet: CSSStyleSheet;
    private _tabbingDirection: number = 1;
    declare private _trigger: typeof triggerGridEvent;
    declare private static _nextUid: number;
    private _uid: string = "_sleekgrid_" + (SleekGrid._nextUid = (SleekGrid._nextUid || 0) + 1) + "_";
    private _viewportInfo: ViewportInfo = {} as any;
    private _vScrollDir: number = 1;

    private _boundAncestorScroll: HTMLElement[] = [];
    declare private _colResizeDisposer: AbortController;
    declare private _container: HTMLElement;
    declare private _focusSink1: HTMLElement;
    declare private _focusSink2: HTMLElement;
    declare private _groupingPanel: HTMLElement;
    declare private _eventDisposer: AbortController;

    /** Fired when the active cell changes ({@link ArgsCell}). */
    readonly onActiveCellChanged: EventEmitter<ArgsCell> = new EventEmitter<ArgsCell>();
    /** Fired when the active cell's box/position changes (scroll/ancestor scroll). */
    readonly onActiveCellPositionChanged: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();
    /** Fired when the Add-New row attempts to create a new item. */
    readonly onAddNewRow: EventEmitter<ArgsAddNewRow> = new EventEmitter<ArgsAddNewRow>();
    /** Static emitter also fired after any grid is initialized. */
    static readonly onAfterInit: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();
    /** Fired after {@link SleekGrid.init} completes for this instance. */
    readonly onAfterInit: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();
    /** Before a cell editor is destroyed (allows intercept). */
    readonly onBeforeCellEditorDestroy: EventEmitter<ArgsEditorDestroy> = new EventEmitter<ArgsEditorDestroy>();
    /** Before the grid is destroyed. */
    readonly onBeforeDestroy: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();
    /** Cancelable; before a cell becomes editable. */
    readonly onBeforeEditCell: EventEmitter<ArgsCellEdit> = new EventEmitter<ArgsCellEdit>();
    /** Before a footer-row column node is removed. */
    readonly onBeforeFooterRowCellDestroy: EventEmitter<ArgsColumnNode> = new EventEmitter<ArgsColumnNode>();
    /** Before a header column node is removed. */
    readonly onBeforeHeaderCellDestroy: EventEmitter<ArgsColumnNode> = new EventEmitter<ArgsColumnNode>();
    /** Before a header-row column node is removed. */
    readonly onBeforeHeaderRowCellDestroy: EventEmitter<ArgsColumnNode> = new EventEmitter<ArgsColumnNode>();
    /** After an editor commits a cell change. */
    readonly onCellChange: EventEmitter<ArgsCellChange> = new EventEmitter<ArgsCellChange>();
    /** After `setCellCssStyles`/`addCellCssStyles`/`removeCellCssStyles`. */
    readonly onCellCssStylesChanged: EventEmitter<ArgsCssStyle> = new EventEmitter<ArgsCssStyle>();
    /** Click on a cell's canvas. */
    readonly onClick: EventEmitter<ArgsCell, MouseEvent> = new EventEmitter<ArgsCell, MouseEvent>();
    /** After columns are reordered (drag or API). */
    readonly onColumnsReordered: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();
    /** After columns are resized. */
    readonly onColumnsResized: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();
    /** Forwarded by editors in composite-edit mode when a field value changes. */
    readonly onCompositeEditorChange: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();
    /** Context menu on the grid canvas (opportunity to suppress/override). */
    readonly onContextMenu: EventEmitter<ArgsGrid, UIEvent> = new EventEmitter<ArgsGrid, UIEvent>();
    /** Double-click on a cell. */
    readonly onDblClick: EventEmitter<ArgsCell, MouseEvent> = new EventEmitter<ArgsCell, MouseEvent>();
    /** Ongoing drag (after threshold). */
    readonly onDrag: EventEmitter<ArgsDrag, UIEvent> = new EventEmitter<ArgsDrag, UIEvent>();
    /** End of drag lifecycle. */
    readonly onDragEnd: EventEmitter<ArgsDrag, UIEvent> = new EventEmitter<ArgsDrag, UIEvent>();
    /** Initial drag attempt (cancelable via `stopImmediatePropagation`). */
    readonly onDragInit: EventEmitter<ArgsDrag, UIEvent> = new EventEmitter<ArgsDrag, UIEvent>();
    /** When drag start threshold is passed. */
    readonly onDragStart: EventEmitter<ArgsDrag, UIEvent> = new EventEmitter<ArgsDrag, UIEvent>();
    /** After a footer-row cell is created. */
    readonly onFooterRowCellRendered: EventEmitter<ArgsColumnNode> = new EventEmitter<ArgsColumnNode>();
    /** After a header cell is created. */
    readonly onHeaderCellRendered: EventEmitter<ArgsColumnNode> = new EventEmitter<ArgsColumnNode>();
    /** Click on a header column. */
    readonly onHeaderClick: EventEmitter<ArgsColumn, MouseEvent> = new EventEmitter<ArgsColumn, MouseEvent>();
    /** Context menu on a header column. */
    readonly onHeaderContextMenu: EventEmitter<ArgsColumn, MouseEvent> = new EventEmitter<ArgsColumn, MouseEvent>();
    /** After the header cell of a group of columns is created. */
    readonly onHeaderGroupRendered: EventEmitter<ArgsHeaderGroupNode> = new EventEmitter<ArgsHeaderGroupNode>();
    /** Mouse entered a header column. */
    readonly onHeaderMouseEnter: EventEmitter<ArgsColumn, MouseEvent> = new EventEmitter<ArgsColumn, MouseEvent>();
    /** Mouse left a header column. */
    readonly onHeaderMouseLeave: EventEmitter<ArgsColumn, MouseEvent> = new EventEmitter<ArgsColumn, MouseEvent>();
    /** After a header-row (filter) cell is created. */
    readonly onHeaderRowCellRendered: EventEmitter<ArgsColumnNode> = new EventEmitter<ArgsColumnNode>();
    /** Keydown forwarded from focus sinks/canvases. */
    readonly onKeyDown: EventEmitter<ArgsCell, KeyboardEvent> = new EventEmitter<ArgsCell, KeyboardEvent>();
    /** Mouse entered a cell's canvas target. */
    readonly onMouseEnter: EventEmitter<ArgsGrid, MouseEvent> = new EventEmitter<ArgsGrid, MouseEvent>();
    /** Mouse left a cell (entering the canvas background). */
    readonly onMouseLeave: EventEmitter<ArgsGrid, MouseEvent> = new EventEmitter<ArgsGrid, MouseEvent>();
    /** Raw scroll offsets after `handleScroll` (viewport and H-sync applied). */
    readonly onScroll: EventEmitter<ArgsScroll> = new EventEmitter<ArgsScroll>();
    /** After the selected-rows set changes (via selection model). */
    readonly onSelectedRowsChanged: EventEmitter<ArgsSelectedRowsChange> = new EventEmitter<ArgsSelectedRowsChange>();
    /** After header-driven sort toggling (single or multi). */
    readonly onSort: EventEmitter<ArgsSort> = new EventEmitter<ArgsSort>();
    /** When `commitCurrentEdit()` fails validation. */
    readonly onValidationError: EventEmitter<ArgsValidationError> = new EventEmitter<ArgsValidationError>();
    /** After the viewport is re-rendered following a scroll. */
    readonly onViewportChanged: EventEmitter<ArgsGrid> = new EventEmitter<ArgsGrid>();

    /**
     * Constructs and initializes a new SleekGrid inside `container`.
     * Auto-initializes unless `explicitInitialization` is set.
     * @param container - Selector, element or jQuery/array-like container.
     * @param data - DataView or plain array of items.
     * @param columns - Initial column definitions.
     * @param options - Grid options merged with {@link gridDefaults}.
     */
    constructor(container: string | HTMLElement | ArrayLike<HTMLElement>, data: any, columns: Column<TItem>[], options: GridOptions<TItem>) {

        this._data = data;
        this._colDefaults = Object.assign({}, columnDefaults);

        this._options = options = Object.assign({}, gridDefaults, options);
        // @ts-ignore
        options.jQuery = this._jQuery = options.jQuery === void 0 ? (typeof jQuery !== "undefined" ? jQuery : void 0) : options.jQuery;
        // @ts-ignore
        options.sanitizer = options.sanitizer === void 0 ? formatterContext().sanitizer : options.sanitizer;

        if (this._jQuery && container instanceof (this._jQuery as any))
            this._container = (container as any)[0];
        else if (container instanceof Element)
            this._container = container as HTMLElement;
        else if (typeof container === "string")
            this._container = document.querySelector(container);
        else if (container.length)
            this._container = container[0];

        if (this._container == null) {
            throw new Error("SleekGrid requires a valid container, " + container + " does not exist in the DOM.");
        }

        this._container.classList.add('slick-container');

        this._emptyNode = options.emptyNode ?? (this._jQuery ? defaultJQueryEmptyNode.bind(this._jQuery) : defaultEmptyNode);
        this._removeNode = options.removeNode ?? (this._jQuery ? defaultJQueryRemoveNode.bind(this._jQuery) : defaultRemoveNode);

        const boundThis = bindThis(this);
        this._eventDisposer = new AbortController();
        this._on = addListener.bind({ eventDisposer: this._eventDisposer, jQuery: this._jQuery, uid: this._uid });
        this._off = removeListener.bind({ jQuery: this._jQuery, uid: this._uid });
        this._trigger = triggerGridEvent.bind(this);

        if ((options as any)?.createPreHeaderPanel) {
            // for compat, as draggable grouping plugin expects preHeaderPanel for grouping
            options.groupingPanel ??= true;
            if (options.groupingPanelHeight == null && (options as any).preHeaderPanelHeight != null)
                options.groupingPanelHeight = (options as any).preHeaderPanelHeight;
            if (options.showGroupingPanel == null && (options as any).showPreHeaderPanel != null)
                options.showGroupingPanel = (options as any).showPreHeaderPanel;
        }

        this._options.rtl = this._options.rtl ??
            (document.body.classList.contains('rtl') || (typeof getComputedStyle != "undefined" &&
                getComputedStyle(this._container).direction == 'rtl'));

        if (this._options.rtl)
            this._container.classList.add('rtl');
        else
            this._container.classList.add('ltr');

        const { signals, refs } = createGridSignalsAndRefs();
        this._refs = refs;
        this._mapBands = mapBands.bind(null, refs);
        this._forEachBand = forEachBand.bind(null, refs);
        this._signals = signals;

        const frozenTopBottomChanged = () => {
            if (this._initialized) {
                this.endKeptEdit();
                // the frozen rows are limited by the number of rows, so they also change with the data, e.g. when
                // the first rows arrive, and their panes had no height while there were none
                this.setPaneHeights?.();
                this.invalidateAllRows?.();
                this.render?.();
            }
        };
        const pinnedStartEndChanged = () => {
            this.endKeptEdit();
            if (this._changingColumns > 0)
                this._pinnedColsChanged = true;
            else if (this._initialized)
                this.invalidateColumns();
        };
        this._signalsDisposers.push(observeSignal(signals.frozenTopRows, frozenTopBottomChanged));
        this._signalsDisposers.push(observeSignal(signals.frozenBottomRows, frozenTopBottomChanged));
        this._signalsDisposers.push(observeSignal(signals.pinnedStartCols, pinnedStartEndChanged));
        this._signalsDisposers.push(observeSignal(signals.pinnedEndCols, pinnedStartEndChanged));

        // the pinned bands and the frozen panes are only shown when they have columns or rows, and a style
        // can't tell that from them, as each one is a separate element, so the container tells whether they
        // are there, e.g. for the styles of the edges of the grid
        const updateFrozenPinned = () => {
            this._container.classList.toggle("sg-has-start", signals.pinnedStartCols.value > 0);
            this._container.classList.toggle("sg-has-end", signals.pinnedEndCols.value > 0);
            this._container.classList.toggle("sg-has-top", signals.frozenTopRows.value > 0);
            this._container.classList.toggle("sg-has-bottom", signals.frozenBottomRows.value > 0);
        };
        this._signalsDisposers.push(observeSignal(signals.pinnedStartCols, updateFrozenPinned));
        this._signalsDisposers.push(observeSignal(signals.pinnedEndCols, updateFrozenPinned));
        this._signalsDisposers.push(observeSignal(signals.frozenTopRows, updateFrozenPinned));
        this._signalsDisposers.push(observeSignal(signals.frozenBottomRows, updateFrozenPinned));

        this.validateAndEnforceOptions();
        this.setOptionDependentSignals();

        this._colDefaults.width = options.defaultColumnWidth;
        this._editController = {
            "commitCurrentEdit": boundThis.commitCurrentEdit,
            "cancelCurrentEdit": boundThis.cancelCurrentEdit
        };

        this._emptyNode(this._container);

        this._container.style.overflow = "hidden";
        this._container.style.outline = "0";
        this._container.classList.add(this._uid);

        // set up a positioning container if needed
        if (!/relative|absolute|fixed/.test(getComputedStyle(this._container).position)) {
            this._container.style.position = "relative";
        }

        this._container.appendChild(<div class="slick-focus-sink" tabindex={0} ref={el => this._focusSink1 = el} />);

        this._layout = typeof options.layoutEngine === "function" ? options.layoutEngine() : (options.layoutEngine ?? new BasicLayout());

        this.setAllCols(columns, { initProps: true });
        this._scrollDims = getScrollBarDimensions();

        if (options.groupingPanel) {
            this.createGroupingPanel();
        }

        const prevLifecycleRoot = currentLifecycleRoot(this._container);
        try {
            this._layout.init({
                onAfterInit: this.onAfterInit,
                getAllColumns: boundThis.getAllColumns,
                getColumns: boundThis.getColumns,
                getContainerNode: boundThis.getContainerNode,
                getDataLength: boundThis.getDataLength,
                getOptions: boundThis.getOptions,
                getSignals: boundThis.getSignals,
                getViewportInfo: boundThis.getViewportInfo,
                refs: this._refs,
                removeNode: this._removeNode,
                registerPlugin: boundThis.registerPlugin,
                unregisterPlugin: boundThis.unregisterPlugin,
                getPluginByName: boundThis.getPluginByName
            });

            if (options.bodyScroller)
                this.createBodyScroller();

            this.applyLegacyHeightOptions();
        }
        finally {
            currentLifecycleRoot(prevLifecycleRoot);
        }

        this._container.append(this._focusSink2 = this._focusSink1.cloneNode() as HTMLElement);

        if (options.viewportClass)
            this.getViewports().forEach(vp => addCssClass(vp, options.viewportClass));

        if (!options.explicitInitialization) {
            this.init();
        }

        this.bindToData();
    }

    private applyLegacyHeightOptions() {
        applyLegacyHeightOptions({ groupingPanel: this._groupingPanel, opt: this._options, refs: this._refs });
    }

    private createGroupingPanel() {
        if (this._groupingPanel)
            return;

        this._groupingPanel = <div hidden={!this._options.showGroupingPanel} class="slick-grouping-panel">
            {(this._options as any).createPreHeaderPanel && <div class="slick-preheader-panel" />}
        </div> as HTMLElement;

        this._focusSink1?.insertAdjacentElement("afterend", this._groupingPanel);
    }

    private getSignals(): GridSignals {
        return this._signals;
    }

    /**
     * Performs one-time DOM and event binding after construction. No-ops if
     * already initialized. Computes sizes, creates headers/footers and binds
     * scroll/keyboard/mouse handlers.
     */
    init(): void {
        if (this._initialized)
            return;

        try {
            this.calcViewportSize();
            this._layout.adjustFrozenRowsOption?.();

            // header columns and cells may have different padding/border skewing width calculations (box-sizing, hello?)
            // calculate the diff so we can set consistent sizes
            this.measureCellPaddingAndBorder();
            this.setOverflow();
            this.updateViewColLeftRight();
            this.adjustPinnedColsLimit();
            this.createCssRules();
            this.createColumnHeaders();
            this.createColumnFooters();
            this.applyColumnWidths()
            this.setupColumnSort();
        } finally {
            this._initialized = true;
        }
        this.resizeCanvas();
        this.bindAncestorScrollEvents();

        const boundThis = bindThis(this);
        this._on(this._container, "resize", boundThis.resizeCanvas);
        window.addEventListener("beforeprint", boundThis.beforePrint, { signal: this._eventDisposer?.signal });
        window.addEventListener("afterprint", boundThis.afterPrint, { signal: this._eventDisposer?.signal });

        const scrollContainerX = this.getScrollContainerX();
        const bodyScroller = this._bodyScroller;
        [...this.getViewports(), bodyScroller].filter(Boolean).forEach(vp => {
            let scrollTicking = false;
            this._on(vp, "scroll", (e) => {
                // a pinned pane scrolled on its own, e.g. with the scrollbar of the end pane, or the focus moving into a
                // row that was hidden, so the main pane follows it, and then brings every pane to its position; the
                // position the grid gave the pane itself is not followed back, so a late echo can not undo a newer one;
                // the panes in a body scroller do not scroll vertically
                if (!bodyScroller && vp !== scrollContainerX && vp.classList.contains("sg-body")) {
                    const top = vp.scrollTop;
                    if (Math.abs(top - scrollContainerX.scrollTop) >= 1 && Math.abs(top - this._scrollTop) >= 1)
                        scrollContainerX.scrollTop = top;
                }
                if (!scrollTicking) {
                    scrollTicking = true;

                    window.requestAnimationFrame(() => {
                        scrollTicking = false;
                        // the grid may be destroyed since
                        this._refs && this.handleScroll();
                    });
                }
            });
            // the body scroller scrolls its panes itself, so the wheel over them is left to the browser
            if (vp !== scrollContainerX && !(bodyScroller && (vp === bodyScroller || vp.classList.contains("sg-body")))) {
                this._on(vp, "wheel", boundThis.handleMouseWheel as any);
                this._on(vp, "mousewheel" as any, boundThis.handleMouseWheel);
            }
        });

        if (bodyScroller) {
            // its scrollbar scrolls the main pane
            this._on(this._hbar, "scroll", boundThis.handleHBarScroll);
            // the wheel over the panes of the pinned columns scrolls them vertically with the scroller, which the browser
            // does, and the main pane horizontally, which they can not do themselves; the listener is passive, so that
            // the browser does not wait for it before it scrolls
            this._mapBands(band => band.key !== "main" ? band.canvas.body?.parentElement : null).forEach(vp =>
                this._on(vp, "wheel", boundThis.handlePinnedWheelX, { passive: true }));
        }

        this._forEachBand(band => {
            const hs = band.headerCols;
            if (hs) {
                hs.onselectstart = () => false;
                this._on(hs, "contextmenu", boundThis.handleHeaderContextMenu);
                this._on(hs, "click", boundThis.handleHeaderClick);
                if (this._jQuery) {
                    this._jQuery(hs)
                        .on('mouseenter.' + this._uid, '.slick-header-column', boundThis.handleHeaderMouseEnter)
                        .on('mouseleave.' + this._uid, '.slick-header-column', boundThis.handleHeaderMouseLeave);
                }
                else {
                    // need to reimplement this similar to jquery events
                    this._on(hs, "mouseenter", e => (e.target as HTMLElement)?.classList?.contains("slick-header-column") &&
                        boundThis.handleHeaderMouseEnter(e), { capture: true });
                    this._on(hs, "mouseleave", e => (e.target as HTMLElement)?.classList?.contains("slick-header-column") &&
                        boundThis.handleHeaderMouseLeave(e), { capture: true });
                }
            }

            band.headerRowCols && this._on(band.headerRowCols.parentElement, 'scroll', boundThis.handleHeaderFooterRowScroll);
            band.footerRowCols && this._on(band.footerRowCols.parentElement, 'scroll', boundThis.handleHeaderFooterRowScroll);
        });

        [this._focusSink1, this._focusSink2].forEach(fs => this._on(fs, "keydown", boundThis.handleKeyDown));

        const canvases = Array.from<HTMLElement>(this.getCanvases());
        canvases.forEach(canvas => {
            this._on(canvas, "keydown", boundThis.handleKeyDown)
            this._on(canvas, "click", boundThis.handleClick)
            this._on(canvas, "dblclick", boundThis.handleDblClick)
            this._on(canvas, "contextmenu", boundThis.handleContextMenu);
            this._on(canvas, "mouseover", boundThis.handleRowMouseOver);
            this._on(canvas, "mouseleave", () => this.setHoverRow(null));
        });

        this._draggableInstance = Draggable({
            containerElement: this._container,
            //allowDragFrom: 'div.slick-cell',
            // the slick cell parent must always contain `.dnd` and/or `.cell-reorder` class to be identified as draggable
            //allowDragFromClosest: 'div.slick-cell.dnd, div.slick-cell.cell-reorder',
            preventDragFromKeys: ['ctrlKey', 'metaKey'],
            onDragInit: boundThis.handleDragInit,
            onDragStart: boundThis.handleDragStart,
            onDrag: boundThis.handleDrag,
            onDragEnd: boundThis.handleDragEnd
        });

        canvases.forEach(canvas => {
            if (this._jQuery) {
                this._jQuery(canvas)
                    .on('mouseenter.' + this._uid, '.slick-cell', boundThis.handleMouseEnter)
                    .on('mouseleave.' + this._uid, '.slick-cell', boundThis.handleMouseLeave);
            }
            else {
                this._on(canvas, "mouseenter", e => (e.target as HTMLElement)?.classList?.contains("slick-cell") && boundThis.handleMouseEnter(e), { capture: true });
                this._on(canvas, "mouseleave", e => (e.target as HTMLElement)?.classList?.contains("slick-cell") && boundThis.handleMouseLeave(e), { capture: true });
            }
        });

        // Work around http://crbug.com/312427.
        if (navigator.userAgent.toLowerCase().match(/webkit/) &&
            navigator.userAgent.toLowerCase().match(/macintosh/)) {
            canvases.forEach(c => {
                this._on(c, "wheel" as any, boundThis.handleMouseWheel as any);
                this._on(c, "mousewheel" as any, boundThis.handleMouseWheel as any);
            });
        }

        SleekGrid.onAfterInit.notify({ grid: this });
        this.onAfterInit.notify({ grid: this });
    }

    /**
     * Prepend-registers a plugin and calls its `init(this)` immediately.
     * @param plugin - Grid plugin to add.
     */
    registerPlugin(plugin: GridPlugin): void {
        this._plugins.unshift(plugin);
        plugin.init(this);
        this.bindGroupItemMetadataProvider(plugin);
    }

    /**
     * Unregisters a plugin by identity, calling `destroy()` when available.
     * @param plugin - Plugin instance previously passed to {@link SleekGrid.registerPlugin}.
     */
    unregisterPlugin(plugin: GridPlugin): void {
        for (let i = this._plugins.length; i >= 0; i--) {
            if (this._plugins[i] === plugin) {
                if (this._plugins[i].destroy) {
                    this._plugins[i].destroy();
                }
                this._plugins.splice(i, 1);
                break;
            }
        }
    }

    /**
     * Looks up a registered plugin by its `pluginName`.
     * @param name - Plugin name.
     * @returns Matching plugin or `undefined`.
     */
    getPluginByName(name: string): GridPlugin {
        for (let i = this._plugins.length - 1; i >= 0; i--) {
            if (this._plugins[i].pluginName === name)
                return this._plugins[i];
        }
    }

    /**
     * Attaches a selection model, unregistering any previous one.
     * @param model - The new selection model, or `null` to detach.
     */
    setSelectionModel(model: SelectionModel): void {
        const hadModel = !!this._selectionModel;
        this.unregisterSelectionModel();

        // the cells that the previous model selected would stay marked as selected otherwise, so its selection
        // is cleared, which also tells the subscribers of onSelectedRowsChanged that its rows are not selected
        if (hadModel)
            this.handleSelectedRangesChanged(null, []);

        this._selectionModel = model;
        if (this._selectionModel) {
            this._selectionModel.init(this);
            this._selectionModel.onSelectedRangesChanged.subscribe(bindThis(this).handleSelectedRangesChanged);
        }
    }

    private unregisterSelectionModel(): void {
        if (!this._selectionModel)
            return;

        this._selectionModel.onSelectedRangesChanged.unsubscribe(this.handleSelectedRangesChanged);
        this._selectionModel.destroy?.();
    }

    /**
     * Returns native scrollbar thickness for the current environment.
     * @returns Object with `width` and `height` in pixels.
     */
    getScrollBarDimensions(): { width: number; height: number; } {
        return this._scrollDims;
    }

    /**
     * Returns the currently displayed (reserved) scrollbar space, accounting
     * for auto/hidden scrollbars.
     * @returns Object with `width` and `height` of displayed scrollbar area.
     */
    getDisplayedScrollbarDimensions(): { width: number; height: number; } {
        return {
            width: this._viewportInfo.hasVScroll ? this._scrollDims.width : 0,
            height: this._viewportInfo.hasHScroll ? this._scrollDims.height : 0
        };
    }

    /**
     * Returns the absolute minimum column width derived from header/cell box sizing.
     */
    getAbsoluteColumnMinWidth(): number {
        return this._absoluteColMinWidth;
    }

    /**
     * Returns the currently attached selection model, if any.
     * @returns The active {@link SelectionModel}.
     */
    getSelectionModel(): SelectionModel {
        return this._selectionModel;
    }

    private getBandRefsForCell(cell: number): GridBandRefs {
        const refs = this._refs;
        if (cell != null) {
            if (refs.pinnedStartLast >= 0 && cell <= refs.pinnedStartLast)
                return refs.start;
            if (refs.pinnedEndFirst != Infinity && cell >= refs.pinnedEndFirst)
                return refs.end;
        }
        return refs.main;
    }

    /**
     * Returns summarized layout support/indices for the current layout engine.
     * @returns {@link GridLayoutInfo} with frozen/pinned counters and capability flags.
     */
    public getLayoutInfo(): GridLayoutInfo {
        const { frozenTopRows, frozenBottomRows, pinnedStartCols, pinnedEndCols } = this._refs;
        const { supportFrozenRows, supportFrozenBottom, supportPinnedCols, supportPinnedEnd } = this._layout;
        return {
            frozenTopRows,
            frozenBottomRows,
            pinnedStartCols,
            pinnedEndCols,
            supportFrozenRows,
            supportFrozenBottom,
            supportPinnedCols,
            supportPinnedEnd
        };
    }

    /**
     * Returns the canvas element for the band/pane that owns `row`/`cell`.
     * @param row - Optional view row hint for frozen-pane disambiguation.
     * @param cell - Optional cell hint for pinned-band disambiguation.
     */
    getCanvasNode(row?: number, cell?: number): HTMLElement {
        const refs = this._refs;
        const band = this.getBandRefsForCell(cell);
        if (row != null) {
            const { frozenBottomFirst, frozenTopLast } = this._refs;
            if (frozenBottomFirst >= 0 && row >= frozenBottomFirst)
                return band.canvas.bottom;
            if (frozenTopLast != Infinity && row <= frozenTopLast)
                return band.canvas.top;
        }
        return band.canvas.body;
    }

    /**
     * Returns all rendered canvases across bands/panes (jQuery-wrapped when available).
     */
    getCanvases(): any | HTMLElement[] {
        const canvases = getAllCanvasNodes(this._refs);
        return this._jQuery ? this._jQuery(canvases) : canvases;
    }

    /**
     * Returns the canvas that last received focus/interaction, optionally
     * resolving from an event for plugin compatibility.
     * @param e - Optional event whose target is used to resolve the canvas.
     */
    getActiveCanvasNode(e?: { target: EventTarget }): HTMLElement {
        if (e) { // compatibility with celldecorator plugin
            this._activeCanvasNode = (e.target as HTMLElement)?.closest?.('.grid-canvas');
        }
        return this._activeCanvasNode;
    }

    /**
     * Returns the viewport that owns `row`/`cell` (the canvas's parent).
     * @param row - Optional row hint.
     * @param cell - Optional cell hint.
     */
    getViewportNode(row?: number, cell?: number): HTMLElement {
        return this.getCanvasNode(row, cell)?.parentElement;
    }

    private getViewportInfo() {
        return this._viewportInfo;
    }

    private getViewports(): HTMLElement[] {
        return getAllViewportNodes(this._refs);
    }

    /**
     * Returns the active viewport, optionally resolving from an event for plugin compat.
     * @param e - Optional event whose target is used to resolve the viewport.
     */
    getActiveViewportNode(e?: { target: EventTarget }): HTMLElement {
        if (e) { // compatibility with celldecorator plugin
            this._activeViewportNode = (e.target as HTMLElement)?.closest?.('.slick-viewport');
        }

        return this._activeViewportNode;
    }

    private getAvailableWidth() {
        return this._viewportInfo.hasVScroll ? this._viewportInfo.width - this._scrollDims.width : this._viewportInfo.width;
    }

    private applyColumnWidths(): void {

        applyColumnWidths({
            cols: this.getColumns(),
            cssColRulesL: this._cssColRulesL,
            cssColRulesR: this._cssColRulesR,
            container: this._container,
            opts: this.getOptions(),
            refs: this._refs
        });
    }

    private adjustPinnedColsLimit() {
        const colCount = this._cols.length;
        let pinnedAvail = colCount;
        const config = this._refs.config;
        let pinnedStartCols = config.pinnedStartCols > 0 ? Math.min(config.pinnedStartCols, pinnedAvail) : 0;
        pinnedAvail -= pinnedStartCols;
        let pinnedEndCols = config.pinnedEndCols > 0 ? Math.min(config.pinnedEndCols, pinnedAvail) : 0;
        do {
            const calc = this.calcCanvasBandWidths({ pinnedStartLast: pinnedStartCols - 1, pinnedEndFirst: pinnedEndCols > 0 ? colCount - pinnedEndCols : Infinity });
            if (calc.mainBand >= 100)
                break;

            if (pinnedEndCols > 0)
                pinnedEndCols--;
            else if (pinnedStartCols > 0)
                pinnedStartCols--;
            else
                break;
        } while (true);

        this._refs.config.pinnedLimit = pinnedStartCols + pinnedEndCols;
    }

    private calcCanvasBandWidths(opt?: { pinnedStartLast: number, pinnedEndFirst: number }) {
        const result = { start: 0, main: 0, end: 0, startBand: 0, endBand: 0, mainBand: 0, hasHScroll: false };
        const cols = this._cols;
        const pinnedStartLast = opt?.pinnedStartLast ?? this._refs.pinnedStartLast;
        const pinnedEndFirst = opt?.pinnedEndFirst ?? this._refs.pinnedEndFirst;
        const start = this._refs.start;
        const end = this._refs.end;
        let c = cols.length;
        while (c--) {
            if (c <= pinnedStartLast) {
                result.start += cols[c].width;
            }
            else if (c >= pinnedEndFirst) {
                result.end += cols[c].width;
            }
            else {
                result.main += cols[c].width;
            }
        }
        result.hasHScroll = this.getAvailableWidth() < result.main + result.start + result.end;

        const startViewport = start.canvas.body?.parentElement;
        const endViewport = end.canvas.body?.parentElement;
        result.startBand = result.start + ((startViewport?.offsetWidth || 0) - (startViewport?.clientWidth || 0)); // include pinned start border
        result.endBand = result.end + ((endViewport?.offsetWidth || 0) - (endViewport?.clientWidth || 0)); // include pinned end border
        // the scrollbar of a body scroller is after the end pane, and in none of the panes
        const scrollerBar = this._bodyScroller ? this._bodyScroller.offsetWidth - this._bodyScroller.clientWidth : 0;
        result.mainBand = this._viewportInfo.width - result.startBand - result.endBand - scrollerBar;
        if (result.mainBand < 0) {
            result.mainBand = 0;
        }
        return result;
    }

    /**
     * Places the vertical scrollbar after the columns pinned to the end, see the `endPaneScrollbar` option: the end pane
     * gets the `sg-vbar-end` class of the container, and the main pane reaches under it by the width of its scrollbar,
     * `--sg-vbar-hide`, so that the scrollbar of the main pane is covered. An overlay scrollbar takes no room, so 12px
     * hide it, and the main pane can scroll further by that, `--sg-vbar-pad`, to keep its last column in reach.
     * @returns Whether the scrollbar moved, or its width changed, so the widths of the panes should be measured again.
     */
    private updateEndPaneScrollbar(): boolean {
        const container = this._container;
        if (!container)
            return false;

        const opt = this._options;
        const refs = this._refs;
        // the scrollbar of a body scroller is after the end pane already, and the main pane has none
        const enabled = !this._bodyScroller && opt.endPaneScrollbar !== false && !opt.autoHeight &&
            refs.pinnedEndFirst != null && refs.pinnedEndFirst != Infinity && refs.pinnedEndFirst < this._cols.length;
        const hasBar = enabled && (this._viewportInfo.hasVScroll || !!opt.alwaysShowVerticalScroll);
        const barWidth = this._scrollDims?.width || 0;
        const hide = hasBar ? (barWidth || 12) : 0;
        const pad = hasBar && !barWidth ? hide : 0;

        const style = container.style;
        const changed = container.classList.contains("sg-vbar-end") !== enabled ||
            style.getPropertyValue("--sg-vbar-hide") !== hide + "px";
        container.classList.toggle("sg-vbar-end", enabled);
        style.setProperty("--sg-vbar-hide", hide + "px");
        style.setProperty("--sg-vbar-pad", pad + "px");
        // the width of the main pane that a container query gives the cell that fills its rows includes its
        // vertical scrollbar, or the part of the pane under the end pane, which the cell leaves out
        const ownBar = !enabled && !this._bodyScroller && (this._viewportInfo.hasVScroll || !!opt.alwaysShowVerticalScroll) ? barWidth : 0;
        style.setProperty("--sg-fill-trim", (enabled ? hide : ownBar) + "px");
        return changed;
    }

    /**
     * Marks the container with `sg-scrolled-start` while the main pane is scrolled from its start, and with
     * `sg-scrolled-end` while there is more to scroll towards its end, e.g. for the shadows of the pinned panes.
     */
    private updateScrollEdges(): void {
        const container = this._container;
        const vp = this._refs?.main?.canvas?.body?.parentElement;
        if (!container || !vp)
            return;

        // the scroll position is negative in a right to left grid, as it starts from the right
        const left = Math.abs(vp.scrollLeft);
        container.classList.toggle("sg-scrolled-start", left > 1);
        container.classList.toggle("sg-scrolled-end", Math.ceil(left + vp.clientWidth) < vp.scrollWidth - 1);
    }

    private updateBandCanvasWidths(): boolean {
        // the end pane may get the scrollbar, which its width is measured with below
        this.updateEndPaneScrollbar();
        const oldCanvasWidths = this._mapBands(x => x.canvasWidth);;
        const newCanvasWidths = this.calcCanvasBandWidths();
        const { start, main, end } = this._refs;
        start.canvasWidth = newCanvasWidths.start;
        main.canvasWidth = newCanvasWidths.main;
        end.canvasWidth = newCanvasWidths.end;
        const widthChanged = start.canvasWidth !== oldCanvasWidths[0] ||
            main.canvasWidth !== oldCanvasWidths[1] ||
            end.canvasWidth !== oldCanvasWidths[2];

        this._viewportInfo.hasHScroll = newCanvasWidths.hasHScroll;
        if (this._bodyScroller) {
            const showBar = newCanvasWidths.hasHScroll || !!this._options.alwaysAllowHorizontalScroll;
            this._hbar.hidden = !showBar;
            // scrollbars that take no room, e.g. the ones of touch devices and macOS
            this._hbar.classList.toggle("sg-hbar-overlay", !this._scrollDims?.height);
            this._container.classList.toggle("sg-hscroll", showBar);
        }

        const style = this._cssVarRules?.style ?? this._container.style;
        setStyleProp(style, "--sg-start-width", newCanvasWidths.startBand + "px");
        setStyleProp(style, "--sg-end-width", newCanvasWidths.endBand + "px");
        setStyleProp(style, "--sg-main-width", newCanvasWidths.mainBand + "px");
        setStyleProp(style, "--sg-virtual-width", newCanvasWidths.main + "px");
        this.updateScrollEdges();
        return widthChanged;
    }

    private updateCanvasWidth(forceColumnWidthsUpdate?: boolean): void {
        const widthChanged = this.updateBandCanvasWidths();
        if (widthChanged || forceColumnWidthsUpdate) {
            this.applyColumnWidths();
        }
    }

    private bindAncestorScrollEvents() {
        const refs = this._refs;
        const canvas = refs.main.canvas.body;
        let elem = canvas as HTMLElement;
        while ((elem = elem?.parentNode as HTMLElement) != document.body && elem != null) {
            // bind to scroll containers only
            if (elem == canvas.parentElement || elem.scrollWidth != elem.clientWidth || elem.scrollHeight != elem.clientHeight) {
                this._on(elem, 'scroll', bindThis(this).handleActiveCellPositionChange);
                this._boundAncestorScroll.push(elem);
            }
        }
    }

    private unbindAncestorScrollEvents(): void {
        if (this._boundAncestorScroll) {
            for (const x of this._boundAncestorScroll)
                this._off(x, 'scroll', bindThis(this).handleActiveCellPositionChange);
        }
        this._boundAncestorScroll = [];
    }

    /**
     * Updates a header's title/tooltip in place, re-triggering header lifecycle events.
     * @param columnId - Target column id.
     * @param title - New title text or formatter.
     * @param toolTip - New title attribute.
     */
    updateColumnHeader(columnId: string, title?: string | ColumnFormat<any>, toolTip?: string): void {
        if (!this._initialized) {
            return;
        }

        const idx = this.getColumnIndex(columnId);
        if (idx == null) {
            return;
        }

        const columnDef = this._cols[idx];
        const header = this.getHeaderColumn(idx);
        if (!header)
            return;

        if (title !== undefined) {
            if (typeof title === "function")
                columnDef.nameFormat = title;
            else
                columnDef.name = title;
        }
        if (toolTip !== undefined) {
            columnDef.toolTip = toolTip;
        }

        this._trigger(this.onBeforeHeaderCellDestroy, {
            node: header,
            column: columnDef
        });

        if (toolTip !== undefined)
            header.title = toolTip || "";

        const nameSpan = (header.querySelector(":scope > .slick-column-name") ?? header.firstElementChild) as HTMLElement;
        if (nameSpan) {
            this._emptyNode(nameSpan);
            if (typeof columnDef.nameFormat === "function") {
                const ctx = this.getFormatterContext(-1, idx);
                (ctx as any).enableHtmlRendering = false;
                ctx.value = columnDef.name;
                const fmtResult = columnDef.nameFormat(ctx);
                applyFormatterResultToCellNode(ctx, fmtResult, nameSpan, contentOnly);
            }
            else
                nameSpan.textContent = columnDef.name ?? '';
        }

        this._trigger(this.onHeaderCellRendered, {
            node: header,
            column: columnDef
        });
    }

    /**
     * Returns the header column container for the main band.
     */
    getHeader(): HTMLElement {
        return this._refs.main.headerCols;
    }

    /**
     * Returns the header cell node for `cell` (id or visible index).
     * @param cell - Visible column index or column id.
     */
    getHeaderColumn(cell: number | string): HTMLElement {
        if (typeof cell === "string")
            cell = this.getColumnIndex(cell);

        if (cell == null)
            return null;

        const band = this.getBandRefsForCell(cell);
        return band.headerCols?.children.item(cell - band.cellOffset) as HTMLDivElement;
    }

    /**
     * Returns the grouping panel container, if created.
     */
    getGroupingPanel(): HTMLElement {
        return this._groupingPanel;
    }

    /**
     * Returns the (legacy) pre-header panel node inside the grouping panel.
     */
    getPreHeaderPanel(): HTMLElement {
        return this._groupingPanel?.querySelector('.slick-preheader-panel');
    }

    /**
     * Returns the header-row (filter row) container for the main band.
     */
    getHeaderRow(): HTMLElement {
        return this._refs.main.headerRowCols;
    }

    /**
     * Returns the header-row cell node for `cell`.
     * @param cell - Visible column index or column id.
     */
    getHeaderRowColumn(cell: string | number): HTMLElement {
        if (typeof cell === "string")
            cell = this.getColumnIndex(cell);

        if (cell == null)
            return;

        const band = this.getBandRefsForCell(cell);
        return band.headerRowCols?.children.item(cell - band.cellOffset) as HTMLDivElement;
    }

    /**
     * Returns the footer-row container for the main band.
     */
    getFooterRow(): HTMLElement {
        return this._refs.main.footerRowCols;
    }

    /**
     * Returns the footer-row cell node for `cell`.
     * @param cell - Visible column index or column id.
     */
    getFooterRowColumn(cell: string | number): HTMLElement {
        if (typeof cell === "string")
            cell = this.getColumnIndex(cell);

        if (cell == null)
            return null;

        const band = this.getBandRefsForCell(cell);
        return band.footerRowCols?.children.item(cell - band.cellOffset) as HTMLDivElement;
    }

    /**
     * The column of a header or footer cell that is about to be replaced. By its id, as the index of the cell is the
     * one it had among the columns that were shown before, so it may be the index of another column now, or of none,
     * e.g. when its column was hidden.
     */
    private getColumnOfOldNode(node: HTMLElement): Column<TItem> {
        return this.getColumnById(node.dataset.id) ?? this.getColumnFromNode(node);
    }

    private createColumnFooters(): void {
        this._mapBands(band => band.footerRowCols).forEach(frc => {
            frc.querySelectorAll(".slick-footerrow-column")
                .forEach((el) => {
                    const columnDef = this.getColumnOfOldNode(el as HTMLElement);
                    if (columnDef) {
                        this._trigger(this.onBeforeFooterRowCellDestroy, {
                            node: el as HTMLElement,
                            column: columnDef
                        });
                    }
                })

            this._emptyNode(frc);
        });

        const cols = this._cols;
        for (let i = 0; i < cols.length; i++) {
            const footerRowColsNode = this.getBandRefsForCell(i).footerRowCols;
            if (!footerRowColsNode)
                continue;
            const m = cols[i];

            const footerRowCell = <div class={"slick-footerrow-column l" + i + " r" + i} /> as HTMLElement;
            footerRowCell.dataset.c = i.toString();
            footerRowCell.dataset.id = m.id;
            this._jQuery && this._jQuery(footerRowCell).data("column", m);

            if (m.footerCssClass)
                addCssClass(footerRowCell, m.footerCssClass);
            else if (m.cssClass)
                addCssClass(footerRowCell, m.cssClass);

            footerRowColsNode.appendChild(footerRowCell);

            this._trigger(this.onFooterRowCellRendered, {
                node: footerRowCell,
                column: m
            });
        }
    }

    private createColumnHeaders(): void {
        this._mapBands(band => band.headerCols).forEach(hc => {
            hc.querySelectorAll(".slick-header-column")
                .forEach((el) => {
                    const columnDef = this.getColumnOfOldNode(el as HTMLElement);
                    if (columnDef) {
                        this._trigger(this.onBeforeHeaderCellDestroy, {
                            node: el as HTMLElement,
                            column: columnDef
                        });
                    }
                });

            this._emptyNode(hc);
        });

        this.updateBandCanvasWidths();

        this._mapBands(band => band.headerRowCols).forEach(hrc => {
            hrc.querySelectorAll(".slick-headerrow-column")
                .forEach((el) => {
                    const columnDef = this.getColumnOfOldNode(el as HTMLElement);
                    if (columnDef) {
                        this._trigger(this.onBeforeHeaderRowCellDestroy, {
                            node: el as HTMLElement,
                            column: columnDef
                        });
                    }
                });
            this._emptyNode(hrc);
        });

        const cols = this._cols, refs = this._refs;
        // the last columns under the cells of the lowest row of the groups, where the lines between the groups continue
        const groupDepth = getHeaderGroupDepth(cols);
        const groupEnds = new Set(groupDepth ?
            getHeaderGroupSpans(cols, groupDepth - 1, index => this.getBandRefsForCell(index)).map(x => x.last) : []);
        for (let i = 0; i < cols.length; i++) {
            const m = cols[i];

            const nameSpan = <span class="slick-column-name" /> as HTMLElement;

            if (typeof m.nameFormat === "function") {
                const ctx = this.getFormatterContext(-1, i);
                (ctx as any).enableHtmlRendering = false;
                ctx.value = m.name;
                const fmtResult = m.nameFormat(ctx);
                applyFormatterResultToCellNode(ctx, fmtResult, nameSpan, contentOnly);
            }
            else
                nameSpan.textContent = m.name ?? '';

            const { pinnedStartLast, pinnedEndFirst } = refs;

            const header = this.getBandRefsForCell(i).headerCols.appendChild(
                <div class={["slick-header-column", m.headerCssClass,
                    i <= pinnedStartLast && "frozen pinned-start",
                    i >= pinnedEndFirst && "frozen pinned-end",
                    groupEnds.has(i) && "slick-header-group-end",
                    m.sortable && "slick-header-sortable"]}
                    data-id={m.id} data-c={i} id={`${this._uid}${m.id}`} title={m.toolTip || ""}
                    style={{ width: `${m.width - this._headerColumnWidthDiff}px` }}>
                    {nameSpan}
                    {m.sortable && <span class="slick-sort-indicator"><sub></sub></span>}
                </div> as HTMLElement);

            this._jQuery?.(header).data("column", m);
            this._trigger(this.onHeaderCellRendered, { node: header, column: m });

            if (this._options.showHeaderRow) {
                const headerRowColsNode = this.getBandRefsForCell(i).headerRowCols;
                if (!headerRowColsNode)
                    continue;
                const headerRowCell = headerRowColsNode.appendChild(
                    <div class={"slick-headerrow-column l" + i + " r" + i} data-c={i} data-id={m.id} /> as HTMLElement);
                this._jQuery?.(headerRowCell).data("column", m);
                this._trigger(this.onHeaderRowCellRendered, { node: headerRowCell, column: m });
            }
        }

        this.createHeaderGroups();
        this.setSortColumns(this._sortColumns);
        this.setupColumnResize();
        if (this._options.enableColumnReorder) {
            this.setupColumnReorder();
        }
    }

    /** Creates a header row over the column headers for each level of the groups of the columns. */
    private createHeaderGroups(): void {
        this._headerGroupCells = [];
        const cols = this._cols, depth = getHeaderGroupDepth(cols);
        this._mapBands(band => band.headerGroups).forEach(el => {
            this._emptyNode(el);
            el.hidden = !depth;
        });

        const bandOf = (index: number) => this.getBandRefsForCell(index);
        for (let level = 0; level < depth; level++) {
            const rows = new Map<HTMLElement, HTMLElement>();
            this._mapBands(band => band.headerGroups).forEach(el =>
                rows.set(el, el.appendChild(<div class="slick-header-group-row" /> as HTMLElement)));

            for (const { group, first, last } of getHeaderGroupSpans(cols, level, bandOf)) {
                const node = rows.get(bandOf(first).headerGroups)?.appendChild(
                    <div class={["slick-header-group", group ? group.headerCssClass : "slick-header-group-empty"]}
                        title={group?.toolTip || ""} data-c={first}>
                        {group && <span class="slick-header-group-name">{group.name ?? ""}</span>}
                    </div> as HTMLElement);
                if (!node)
                    continue;

                this._headerGroupCells.push({ node, first, last });
                if (group)
                    this._trigger(this.onHeaderGroupRendered, { node, group, level, columns: cols.slice(first, last + 1) });
            }
        }

        this.applyHeaderGroupWidths();
    }

    private applyHeaderGroupWidths(): void {
        for (const { node, first, last } of this._headerGroupCells) {
            let width = 0;
            for (let i = first; i <= last; i++)
                width += this._cols[i]?.width ?? 0;
            node.style.width = width + "px";
        }
    }

    private setupColumnSort(): void {
        this._columnSortHandler ??= columnSortHandler.bind(this);
        this._mapBands(band => band.headerCols).forEach(el => this._on(el, 'click', this._columnSortHandler));
    }

    private static offset(el: HTMLElement | null) {
        if (!el || !el.getBoundingClientRect)
            return;
        const box = el.getBoundingClientRect();
        const docElem = document.documentElement;
        return {
            top: box.top + window.scrollY - docElem.clientTop,
            left: box.left + window.scrollX - docElem.clientLeft
        };
    }

    declare private sortableColInstances: any[];

    private hasPinnedCols(): boolean {
        const { pinnedStartLast, pinnedEndFirst } = this._refs;
        return pinnedStartLast >= 0 || pinnedEndFirst != Infinity;
    }

    private scrollColumnsLeft(): void {
        this.getScrollContainerX().scrollLeft = this.getScrollContainerX().scrollLeft - 10;
    }

    private scrollColumnsRight(): void {
        this.getScrollContainerX().scrollLeft = this.getScrollContainerX().scrollLeft + 10;
    }

    private setupColumnReorder(): void {
        // @ts-ignore
        if (typeof Sortable === "undefined")
            return;

        this.sortableColInstances?.forEach(x => x.destroy());
        let columnScrollTimer: number = null;

        let canDragScroll: boolean;
        let columnScroll: () => void = null;
        const hasPinnedCols = this.hasPinnedCols();

        const stopColumnScroll = () => {
            clearInterval(columnScrollTimer);
            columnScrollTimer = null;
        };

        // scrolls while the dragged column is at one of the edges of the columns that scroll, or beyond it
        const edgeSize = 20;
        const scrollAtEdge = (pageX: number) => {
            const viewport = this._refs && this.getScrollContainerX();
            if (!canDragScroll || !viewport || pageX == null) {
                stopColumnScroll();
                return;
            }
            const left = SleekGrid.offset(viewport)!.left;
            const scroll = pageX > left + viewport.clientWidth - edgeSize ? bindThis(this).scrollColumnsRight :
                pageX < left + edgeSize ? bindThis(this).scrollColumnsLeft : null;
            if (scroll !== columnScroll || !columnScrollTimer) {
                stopColumnScroll();
                if (columnScroll = scroll)
                    columnScrollTimer = setInterval(() => this._refs ? scroll() : stopColumnScroll(), 100);
            }
        };
        const columnDragOver = (e: MouseEvent) => scrollAtEdge(e.pageX);

        const sortableOptions: any = {
            animation: 50,
            direction: 'horizontal',
            rtl: this._options.rtl,
            chosenClass: 'slick-header-column-dragging',
            ghostClass: 'slick-sortable-placeholder',
            draggable: '.slick-header-column',
            filter: ".slick-resizable-handle, .no-drag",
            preventOnFilter: false,
            dragoverBubble: false,
            revertClone: true,
            scroll: !hasPinnedCols,
            onStart: (e: { item: any; originalEvent: MouseEvent; }) => {
                canDragScroll = !hasPinnedCols ||
                    SleekGrid.offset(e.item)!.left > SleekGrid.offset(this.getScrollContainerX())!.left;

                scrollAtEdge(e.originalEvent?.pageX);
                document.addEventListener("dragover", columnDragOver, { signal: this._eventDisposer?.signal });
                this._container.classList.add('slick-column-reordering');
            },
            onEnd: (e: MouseEvent & { item: any; originalEvent: MouseEvent; }) => {
                const cancel = false;
                this._container.classList.remove('slick-column-reordering');
                document.removeEventListener("dragover", columnDragOver);
                stopColumnScroll();
                if (cancel || !this.getEditorLock()?.commitCurrentEdit()) {
                    return;
                }

                const reorderedCols: Column<TItem>[] = [];
                this._mapBands(band => band.headerCols).forEach((headerCols, i) => {
                    if (!headerCols.contains(e.item))
                        return;
                    this.reorderColumns((this.sortableColInstances[i]?.toArray?.() ?? []));
                });

                e.stopPropagation();
                this.setupColumnResize();
                if (this._activeCellNode) {
                    this.setFocus(); // refocus on active cell
                }
            }
        }

        this.sortableColInstances = this._mapBands(band => band.headerCols).map(x =>
            // @ts-ignore
            Sortable.create(x, sortableOptions));
    }

    private colResizing(cell: number) {
        if (this._options.forceFitColumns && resolveForceFitLimits(this._options.forceFitLimits)) {
            // the others fit around the dragged column while it is dragged
            this.fitColumns({ pinned: cell, colsOnly: true });
        }
        this.updateCanvasWidth(false);
        this.applyColumnHeaderWidths();
        this._options.syncColumnCellResize && this.applyColumnWidths();
    }

    private setupColumnResize(): void {
        this._colResizeDisposer && this._colResizeDisposer.abort();
        this._colResizeDisposer = new AbortController();
        const boundThis = bindThis(this);
        setupColumnResize({
            absoluteColMinWidth: this._absoluteColMinWidth,
            disposer: this._colResizeDisposer,
            colResized: boundThis.columnsResized,
            colResizing: boundThis.colResizing,
            cols: this._cols,
            container: this._container,
            headerColsElements: this._mapBands(band => band.headerCols),
            getEditorLock: boundThis.getEditorLock,
            removeNode: this._removeNode,
            options: this._options
        });
    }

    /**
     * Notifies the grid that column widths changed externally; updates limits,
     * re-applies column widths and re-renders as needed. With `forceFitColumns` and `forceFitLimits`,
     * the changed widths become the base widths and the columns fit again.
     * @param invalidate - When `true`, invalidates and re-renders visible rows.
     */
    public columnsResized(invalidate = true): void {
        if (this._options.forceFitColumns && resolveForceFitLimits(this._options.forceFitLimits) && this._initialized)
            this.fitColumns({ colsOnly: true });
        this.adjustPinnedColsLimit();
        this.applyColumnHeaderWidths();
        this.applyColumnWidths();
        invalidate && this.invalidateAllRows();
        this.updateCanvasWidth(true);
        this.render();
        this._trigger(this.onColumnsResized);
    }

    private setOverflow(): void {
        const alwaysHS = this._options.alwaysAllowHorizontalScroll;
        const alwaysVS = this._options.alwaysShowVerticalScroll;
        const autoHeight = this._options.autoHeight;

        const overflowY = alwaysVS ? "scroll" : autoHeight ? "hidden" : "auto";
        this._refs.main.canvas.body.parentElement.style.overflowX = alwaysHS ? "scroll" : "auto";
        this._refs.main.canvas.body.parentElement.style.overflowY = this._bodyScroller ? "hidden" : overflowY;
        if (this._bodyScroller)
            this._bodyScroller.style.overflowY = overflowY;

        if (this._options.viewportClass)
            this.getViewports().forEach(vp => addCssClass(vp, this._options.viewportClass));
    }

    private measureCellPaddingAndBorder(): void {
        const h = ["border-left-width", "border-right-width", "padding-left", "padding-right"];
        const v = ["border-top-width", "border-bottom-width", "padding-top", "padding-bottom"];

        let el = this._refs.main.headerCols.appendChild(<div class="slick-header-column" style={{ visibility: "hidden" }} /> as HTMLElement);
        this._headerColumnWidthDiff = 0;
        let cs = getComputedStyle(el);
        if (cs.boxSizing != "border-box")
            h.forEach(val => this._headerColumnWidthDiff += parsePx(cs.getPropertyValue(val)) || 0);
        el.remove();

        const r = this.getCanvasNode().appendChild(<div class="slick-row">
            {el = <div class="slick-cell" id="" style={{ visibility: "hidden" }} /> as HTMLElement};
        </div>);
        el.innerHTML = "-";
        this._cellWidthDiff = this._cellHeightDiff = 0;
        cs = getComputedStyle(el);
        if (cs.boxSizing != "border-box") {
            h.forEach(val => this._cellWidthDiff += parsePx(cs.getPropertyValue(val)) || 0);
            v.forEach(val => this._cellHeightDiff += parsePx(cs.getPropertyValue(val)) || 0);
        }
        r.remove();

        this._absoluteColMinWidth = Math.max(this._headerColumnWidthDiff, this._cellWidthDiff);
    }


    private removeCssRules() {
        this._styleNode?.remove();
        this._styleNode = null;
        this._stylesheet = null;
        this._cssColRulesL = null;
        this._cssColRulesR = null;
        this._cssVarRules = null;
    }

    private createCssRules() {
        this._styleNode = createCssRules({
            opt: this._options,
            uid: this._uid,
            container: this._container,
            scrollDims: this._scrollDims,
            cellHeightDiff: this._cellHeightDiff,
            colCount: this._cols.length
        })?.styleNode;

        if (this._styleNode != null && this._stylesheet == null) {
            const res = findStylesheetByUID(this._uid, this._styleNode);
            this._stylesheet = res.stylesheet;
            this._cssColRulesL = res.colCssRulesL;
            this._cssColRulesR = res.colCssRulesR;
            this._cssVarRules = res.varRule;
        }
    }

    /**
     * Tears down the grid, unbinding events, destroying plugins and removing DOM.
     * Clears all `on*` emitters and instance-owned properties.
     */
    destroy(): void {
        // the lock may be shared with other grids, whose edits are left alone
        const editorLock = this.getEditorLock();
        if (editorLock?.isActive(this._editController))
            editorLock.cancelCurrentEdit();

        clearTimeout(this._hRender);
        clearTimeout(this._hEditorLoader);
        clearTimeout(this._hPostRender);
        clearTimeout(this._hPostRenderCleanup);

        this._trigger(this.onBeforeDestroy);

        let i = this._plugins.length;
        while (i--) {
            this.unregisterPlugin(this._plugins[i]);
        }

        if (this._draggableInstance) {
            this._draggableInstance.destroy();
            this._draggableInstance = null;
        }

        if (this._options.enableColumnReorder && this._jQuery && (this._jQuery.fn as any).sortable) {
            (this._jQuery(this._mapBands(band => band.headerCols)).filter(":ui-sortable") as any).sortable("destroy");
        }

        this.unbindAncestorScrollEvents();
        this.unbindFromData();
        this.unregisterSelectionModel();
        if (this._jQuery) {
            this._jQuery(this._container).off("." + this._uid);
            this._jQuery(document).off("." + this._uid);
            this._jQuery(this._container).find(".slick-header-column, .slick-headerrow-column, .slick-footerrow-column, .slick-focus-sink").off("." + this._uid);
            this._jQuery(this._mapBands(band => band.headerCols)).off("." + this._uid);
            this._jQuery(this._mapBands(band => band.headerRowCols)).off("." + this._uid);
            this._jQuery(this._mapBands(band => band.footerRowCols)).off("." + this._uid);
        }
        this.removeCssRules();
        this.sortableColInstances?.forEach(instance => { try { instance.destroy() } catch (e) { console.warn(e); } });

        const refs = this._refs;
        this._signalsDisposers?.forEach(d => d?.());
        this._signalsDisposers = [];
        // they are not in the canvases anymore, and the cells that wait for the cleanup of their column get it now
        this._postProcessCleanupQueue?.splice(0).forEach(entry => {
            const column = entry.cellNode != null ? this._cols?.[entry.columnIdx] : null;
            try {
                column?.asyncPostRenderCleanup?.(entry.cellNode, entry.rowIdx, column);
            }
            catch (e) {
                console.warn(e);
            }
            [entry.cellNode, entry.rowNodeS, entry.rowNodeC, entry.rowNodeE].forEach(node => node && this.removeContentNode(node));
        });
        const canvasNodes = getAllCanvasNodes(refs);
        if (this._jQuery)
            this._jQuery(canvasNodes).off("draginit dragstart dragend drag");
        else
            canvasNodes.forEach(el => el && this._removeNode(el));

        this._layout?.destroy();
        forEachBand(refs, band => disposeBandRefs(band, this._removeNode));
        this._bodyScroller && this._removeNode(this._bodyScroller);
        this._hbar && this._removeNode(this._hbar);
        this._bodyScroller = this._hbar = null;
        this._removeNode(refs.topPanel);
        refs.topPanel = null;

        this._emptyNode(this._container);
        this._eventDisposer?.abort();
        this._colResizeDisposer?.abort();

        for (const k in this) {
            if (!Object.prototype.hasOwnProperty.call(this, k))
                continue;
            if (k.startsWith('on')) {
                const ev: any = this[k];
                if ((ev as EventEmitter)?.clear && (ev as EventEmitter)?.subscribe)
                    (ev as EventEmitter)?.clear();
            }
            delete this[k];
        }
    }

    /**
     * Returns the `editorFactory` from current grid options.
     */
    getEditorFactory(): EditorFactory {
        return this._options.editorFactory;
    }

    /**
     * Returns the current `EditorLock` controlling concurrent edits.
     */
    getEditorLock(): EditorLock {
        return this._options.editorLock;
    }

    /**
     * Returns the grid's internal `EditController` (commit/cancel) bound to this instance.
     */
    getEditController(): EditController {
        return this._editController;
    }

    /**
     * Finds a column by its `id` including hidden columns.
     * @param id - Column id.
     * @returns Matching column or `null`.
     */
    getColumnById(id: string): Column<TItem> {
        return id ? this._allCols[this._allColsById[id]] : null;
    }

    /**
     * Returns the column index for `id`.
     * @param id - Column id.
     * @param opt.inAll - When `true`, searches all columns; otherwise visible columns.
     * @returns Column index or `null` when not found.
     */
    getColumnIndex(id: string, opt?: { inAll?: boolean }): number {
        return id ? (opt?.inAll ? this._allColsById[id] : this._colById[id]) : null;
    }

    /**
     * Auto-fits resizable column widths to the available viewport width.
     * With `forceFitLimits`, fits within the limits, and only while the grid is at least `minGridWidth` wide.
     */
    autosizeColumns(): void {
        this.fitColumns();
    }

    private fitColumns(opt?: { fit?: boolean, pinned?: number, colsOnly?: boolean }): void {
        const vpi = this._viewportInfo,
            // whole pixels: the width of the grid may have a fraction, e.g. as a share of a flex row, and columns
            // fitted to it rounded up would be wider than it, by less than a pixel, which shows a horizontal scrollbar
            availWidth = Math.floor(vpi.hasVScroll ? vpi.width - this._scrollDims.width : vpi.width),
            limits = resolveForceFitLimits(this._options.forceFitLimits);

        const reRender = limits ?
            fitColumnsWithLimits(this._cols, availWidth, this._absoluteColMinWidth, limits, {
                fit: (opt?.fit ?? true) && vpi.width >= resolveMinGridWidth(limits.minGridWidth),
                pinned: opt?.pinned
            }) :
            autosizeColumns(this._cols, availWidth, this._absoluteColMinWidth);

        this._fitReRender ||= reRender;
        if (opt?.colsOnly)
            return;

        this.applyColumnHeaderWidths();
        this.updateCanvasWidth(true);
        if (this._fitReRender) {
            this._fitReRender = false;
            this.invalidateAllRows();
            this.render();
        }
    }

    private applyColumnHeaderWidths(): void {
        if (!this._initialized) { return; }

        let h: HTMLElement;
        for (let i = 0, cols = this._cols, colCount = cols.length, diff = this._headerColumnWidthDiff; i < colCount; i++) {
            h = this.getHeaderColumn(i);
            if (h) {
                // compared with the width that was set, as measuring each header after the one before it is changed
                // makes the browser calculate the layout of the page again for each of them
                const target = (cols[i].width - diff) + 'px';
                if (h.style.width !== target) {
                    h.style.width = target;
                }
            }
        }

        this.applyHeaderGroupWidths();
        this.updateViewColLeftRight();
    }

    /**
     * Sets single-column sorting state.
     * @param columnId - Column id to sort by.
     * @param ascending - Whether ascending.
     */
    setSortColumn(columnId: string, ascending: boolean): void {
        this.setSortColumns([{ columnId: columnId, sortAsc: ascending }]);
    }

    /**
     * Sets multi-column sorting state and updates header sort indicators.
     * @param cols - Sort descriptors (`columnId` + `sortAsc`).
     */
    setSortColumns(cols: ColumnSort[]): void {
        this._sortColumns = cols || [];

        let headerColumnEls: Element[] = [];
        this._mapBands(band => band.headerCols).forEach(el => headerColumnEls = headerColumnEls.concat(Array.from(el.children)));
        headerColumnEls.forEach(hel => {
            hel.classList.remove("slick-header-column-sorted");
            const si = hel.querySelector(".slick-sort-indicator");
            si && si.classList.remove("slick-sort-indicator-asc", "slick-sort-indicator-desc");
        });

        this._sortColumns.forEach((col, i) => {
            if (col.sortAsc == null) {
                col.sortAsc = true;
            }
            const columnIndex = this.getColumnIndex(col.columnId);
            if (columnIndex != null) {
                const header = headerColumnEls[columnIndex];
                if (header) {
                    header.classList.add("slick-header-column-sorted");
                    const si = header.querySelector(".slick-sort-indicator");
                    if (si) {
                        si.classList.add(col.sortAsc ? "slick-sort-indicator-asc" : "slick-sort-indicator-desc");
                        const sub = si.querySelector("sub");
                        sub && (sub.textContent = this._sortColumns.length > 1 ? (i + 1).toString() : "");
                    }
                }
            }
        });
    }

    /**
     * Returns the active sort descriptors.
     */
    getSortColumns(): ColumnSort[] {
        return this._sortColumns;
    }

    private handleSelectedRangesChanged = (e: EventData, ranges: CellRange[]): void => {
        const previousSelectedRows = this._selectedRows.slice(0); // shallow copy previously selected rows for later comparison
        this._selectedRows = [];
        const hash: any = Object.create(null), cols = this._cols;
        for (let i = 0; i < ranges.length; i++) {
            for (let j = ranges[i].fromRow; j <= ranges[i].toRow; j++) {
                if (!hash[j]) {  // prevent duplicates
                    this._selectedRows.push(j);
                    hash[j] = Object.create(null);
                }
                for (let k = ranges[i].fromCell; k <= ranges[i].toCell; k++) {
                    if (this.canCellBeSelected(j, k)) {
                        const cid = cols[k].id;
                        if (!isPollutingKey(j as any) && !isPollutingKey(cid)) {
                            hash[j][cid] = this._options.selectedCellCssClass;
                        }
                    }
                }
            }
        }

        this.setCellCssStyles(this._options.selectedCellCssClass, hash);

        const previousSet = new Set(previousSelectedRows), selectedSet = new Set(this._selectedRows);
        const newSelectedAdditions = this._selectedRows.filter(i => !previousSet.has(i));
        const newSelectedDeletions = previousSelectedRows.filter(i => !selectedSet.has(i));

        if (newSelectedAdditions.length || newSelectedDeletions.length) {
            const caller = e && (e as any).detail && (e as any).detail.caller || 'click';

            this._trigger(this.onSelectedRowsChanged, {
                rows: this.getSelectedRows(),
                previousSelectedRows: previousSelectedRows,
                caller: caller,
                changedSelectedRows: newSelectedAdditions,
                changedUnselectedRows: newSelectedDeletions
            }, e);
        }
    }

    /**
     * Returns all columns including hidden ones (in `setColumns` order).
     */
    getAllColumns(): Column<TItem>[] {
        return this._allCols;
    }

    /**
     * Returns only the currently visible columns in display order.
     */
    getColumns(): Column<TItem>[] {
        return this._cols;
    }

    private updateViewColLeftRight(): void {
        this._colLeft = [];
        this._colRight = [];
        let x = 0, r: number, cols = this._cols, c: number, l: number = cols.length;
        const { pinnedStartLast, pinnedEndFirst } = this._refs;
        for (let c = 0; c < l; c++) {
            if (pinnedStartLast + 1 === c || pinnedEndFirst === c)
                x = 0;
            r = x + cols[c].width;
            this._colLeft[c] = x;
            this._colRight[c] = r;
            x = r;
        }
    }

    private updateViewCols() {
        const allCols = this._allCols;
        let col: Column;
        let cols: Column[] = [];
        const colById: { [key: string]: number } = {};
        for (col of allCols) {
            if (col.visible !== false)
                cols.push(col);
        }

        this.handleFrozenColsOption(cols, this._options);
        this._changingColumns++;
        try {
            cols = this._layout.reorderViewColumns?.(cols, this._refs) ?? cols;
        }
        finally {
            this._changingColumns--;
        }

        this._postRenderActive = this._options.enableAsyncPostRender ?? false;
        this._postCleanupActive = this._options.enableAsyncPostRenderCleanup ?? false;
        for (let i = 0; i < cols.length; i++) {
            col = cols[i];
            colById[col.id] = i;
            if (col.asyncPostRenderCleanup != null)
                this._postCleanupActive = true;
            if (col.asyncPostRender != null)
                this._postRenderActive = true;
        }

        this._cols = cols;
        this._colById = colById;
        this._changingColumns++;
        try {
            this._refs.config.colCount = cols.length;
        }
        finally {
            this._changingColumns--;
        }
    }

    /** Set the initial columns, also calls initColumnProps unless opt.initProps is false */
    private setAllCols(initCols: Column[], opt?: { initProps?: boolean }): void {
        initCols ||= [];
        (opt?.initProps ?? true) && initColumnProps(initCols, this._colDefaults);
        const allColsById: any = {};
        for (let i = 0; i < initCols.length; i++) {
            const col = initCols[i];
            allColsById[col.id] = i;
        }
        this._allCols = initCols;
        this._allColsById = allColsById;
        this.updateViewCols();
    }

    private handleFrozenColsOption(viewCols: Column[], options?: GridOptions) {
        if (options?.frozenColumns == null) {
            delete options?.frozenColumns;
        }
        else {
            let toFreezeStart = options.frozenColumns;
            delete options.frozenColumns;
            let i = 0;
            while (i < viewCols.length) {
                const col = viewCols[i++];
                if (toFreezeStart > 0 && col.visible !== false) {
                    col.frozen = true;
                    toFreezeStart--;
                }
                else if (col.frozen !== undefined && col.frozen !== "end")
                    delete col.frozen;
            }
        }
    }

    /**
     * Replaces the column set and invalidates layout. Tries to preserve
     * identity when called with a permutation of `getColumns()`.
     * @param columns - New columns in desired order.
     */
    setColumns(columns: Column<TItem>[]): void {

        let initProps = true;
        if (columns &&
            this._allCols &&
            this._cols &&
            columns.length === this._cols.length &&
            this._allCols.length > this._cols.length &&
            !columns.some(x => this._cols.indexOf(x) < 0) &&
            !this._cols.some(x => columns.indexOf(x) < 0)) {
            // probably called with grid.setColumns(grid.getColumns()) potentially
            // changing orders / widths etc, try to preserve initial columns
            columns = sortToDesiredOrderAndKeepRest(this._allCols, columns.map(x => x.id));
            initProps = false;
        }

        this.setAllCols(columns, { initProps });
        this.invalidateColumns();
    }

    private internalSetVisibleColumns(columnIds: string[]): boolean {
        const idSet = new Set(columnIds);
        let anyChange = false;
        for (const col of this._allCols) {
            const visible = idSet.has(col.id);
            if ((col.visible !== false) != visible) {
                col.visible = visible;
                anyChange = true;
            }
        }
        return anyChange;
    }

    /**
     * Reorders columns by `columnIds` to become the new visible order.
     * @param columnIds - Desired column id order.
     * @param opt.notify - Whether to emit `onColumnsReordered` (default `true`).
     * @param opt.setVisible - When provided, visibility is set to these ids before reorder.
     */
    public reorderColumns(columnIds: string[], opt?: { notify?: boolean, setVisible?: string[] }): void {
        opt?.setVisible && this.internalSetVisibleColumns(opt.setVisible);
        const newColumns = sortToDesiredOrderAndKeepRest(this._allCols, columnIds);
        this.setAllCols(newColumns, { initProps: false });
        this.invalidateColumns();
        if (opt?.notify ?? true) {
            this._trigger(this.onColumnsReordered, {});
        }
    }

    /**
     * Shows only the columns whose ids are in `columnIds`, optionally reordering them.
     * @param columnIds - Ids of columns to make visible, in desired order.
     * @param opt.reorder - When `true` (default), reorders to `columnIds` order.
     * @param opt.notify - Whether to emit `onColumnsReordered`.
     */
    public setVisibleColumns(columnIds: string[], opt?: { reorder?: boolean, notify?: boolean }): void {
        const visibilityChange = this.internalSetVisibleColumns(columnIds);
        if (opt?.reorder ?? true) {
            this.reorderColumns(columnIds, { notify: opt?.notify });
        }
        else if (visibilityChange) {
            this.setAllCols(this._allCols, { initProps: false });
            this.invalidateColumns();
            if (opt?.notify ?? true)
                this._trigger(this.onColumnsReordered, {});
        }
    }

    /**
     * Invalidates column chrome and virtualization state after column changes.
     * Recomputes pinning, re-creates headers/footers, rebuilds CSS rules and re-renders.
     */
    public invalidateColumns(): void {
        this.updateViewCols();
        this.updateViewColLeftRight();
        if (this._initialized) {
            this._changingColumns++;
            try {
                this.adjustPinnedColsLimit();
                // the size of the grid is measured on the way, so the number of the columns that can be pinned may
                // change after the headers were created for another one, e.g. when the grid got its size just now
                for (let i = 0; i < 3; i++) {
                    this._pinnedColsChanged = false;
                    this.recreateColumns();
                    if (!this._pinnedColsChanged)
                        break;
                }
            }
            finally {
                this._changingColumns--;
            }
            this.getSelectionModel()?.refreshSelections?.();
        }
    }

    private recreateColumns(): void {
        this.updateViewColLeftRight();
        this.setOverflow();
        this.invalidateAllRows();
        this.createColumnHeaders();
        this.createColumnFooters();
        this.updateGrandTotals();
        this.removeCssRules();
        this.createCssRules();
        this.resizeCanvas();
        this.updateCanvasWidth(true);
        this.handleScroll({ forceSync: true });
    }

    /**
     * Returns current merged grid options.
     */
    getOptions(): GridOptions<TItem> {
        return this._options;
    }

    protected prepareForOptionsChange(): void {
        const editorLock = this.getEditorLock();
        if (this._editController && editorLock?.isActive(this._editController) && !editorLock?.commitCurrentEdit()) {
            editorLock?.cancelCurrentEdit();
            return;
        }

        this.makeActiveCellNormal();
    }

    /**
     * Merges `args` into options, validates/updates layout signals and optionally
     * re-renders. Commits or cancels the active edit before changing options, except when only `autoHeight` changes.
     * @param args - Partial options to merge.
     * @param suppressRender - When `true`, suppresses render pass after set.
     * @param suppressColumnSet - When `true`, suppresses `setColumns` from `args.columns`.
     * @param suppressSetOverflow - When `true`, suppresses `setOverflow()` adjustment.
     */
    setOptions(args: GridOptions<TItem>, suppressRender?: boolean, suppressColumnSet?: boolean, suppressSetOverflow?: boolean): void {
        // like a new size, see resizeCanvas, e.g. as the window gets narrower than a phone, which turns autoHeight on
        const keys = Object.keys(args ?? {});
        if (keys.length && keys.every(x => x === "autoHeight"))
            this.keepingEdit(() => this.setOptionsInternal(args, suppressRender, suppressColumnSet, suppressSetOverflow));
        else
            this.setOptionsInternal(args, suppressRender, suppressColumnSet, suppressSetOverflow);
    }

    private setOptionsInternal(args: GridOptions<TItem>, suppressRender: boolean, suppressColumnSet: boolean, suppressSetOverflow: boolean): void {

        if (!this._keepEdit)
            this.prepareForOptionsChange();

        // the options are changed below, and the object is the one of the caller
        args = Object.assign({}, args);

        if (args.groupingPanel && !this._options.groupingPanel)
            this.createGroupingPanel();
        else if (args.groupingPanel != void 0 && !args.groupingPanel && this._groupingPanel)
            this._removeNode(this._groupingPanel);

        if (args.showColumnHeader !== undefined) {
            this.setColumnHeaderVisibility(args.showColumnHeader);
        }

        const addRowChange = "enableAddRow" in args && !args.enableAddRow !== !this._options.enableAddRow;
        if (addRowChange) {
            this.invalidateRow(this.getDataLength());
        }

        const fitChange = ("forceFitColumns" in args && !args.forceFitColumns !== !this._options.forceFitColumns) ||
            ("forceFitLimits" in args && args.forceFitLimits !== this._options.forceFitLimits);
        const fitLimitsBefore = this._options.forceFitLimits;
        const editChange = ("editable" in args && !args.editable !== !this._options.editable) ||
            ("editorFactory" in args && args.editorFactory !== this._options.editorFactory);

        this._options = Object.assign(this._options, args);
        this.validateAndEnforceOptions();
        this.setOptionDependentSignals();

        // a grid without a cursor has no active cell, and the one it had would stay marked otherwise
        if ("enableCellNavigation" in args && !args.enableCellNavigation && this._activeCellNode)
            this.resetActiveCell();

        // taken from the options when the columns are set again, see updateViewCols
        const frozenColumnsChange = args.frozenColumns != null;
        delete args.frozenColumns;
        this._layout.afterSetOptions(args);

        // the panes are measured again for the place of the scrollbar, and the rows rendered again for their filler
        if ("endPaneScrollbar" in args || "autoHeight" in args)
            this.updateCanvasWidth(true);
        // the cells may look different when they can be edited, see isCellEditable
        if ("fillRows" in args || editChange)
            this.invalidateAllRows();

        if (fitChange && this._initialized && !(args.columns && !suppressColumnSet))
            this.applyFitChange(fitLimitsBefore);

        if (args.columns && !suppressColumnSet) {
            this.setColumns(args.columns ?? this._allCols);
        }
        else if (frozenColumnsChange) {
            this.invalidateColumns();
        }

        // the row for adding records needs its room at the end
        if (addRowChange) {
            this.updateRowCount();
        }

        if (!suppressSetOverflow) {
            this.setOverflow();
        }

        if (!suppressRender)
            this.render();
    }

    private applyFitChange(fitLimitsBefore: ForceFitLimits | "none"): void {
        // fitting with limits leaves the base widths, which the columns get back when fitting ends
        const limits = resolveForceFitLimits(fitLimitsBefore) ?? resolveForceFitLimits(this._options.forceFitLimits);
        if (!this._options.forceFitColumns && limits) {
            // also the ones that are hidden now
            const reRender = fitColumnsWithLimits(this._allCols, 0, this._absoluteColMinWidth, limits, { fit: false });
            this.applyColumnHeaderWidths();
            this.updateCanvasWidth(true);
            if (reRender)
                this.invalidateAllRows();
        }
        // the last column has a resize handle only when the columns around may not give way
        this.setupColumnResize();
        this.resizeCanvas();
    }

    private validateAndEnforceOptions(): void {
        if (this._options.autoHeight) {
            this._options.leaveSpaceForNewRows = false;
        }
        if (!this._options.editorLock)
            this._options.editorLock = new EditorLock();
    }

    private setOptionDependentSignals() {
        const sig = this._signals;
        const opt = this._options;
        // a style can tell the active cell from its row, but not whether the row should be highlighted
        this._container?.classList.toggle("slick-highlight-active-row", opt.highlightActiveRow === true);
        // the cursor is a row, so a style marks the row of the active cell, and not the cell
        this._container?.classList.toggle("slick-row-navigation", opt.enableCellNavigation === "row");
        this._container?.classList.toggle("sg-fill-rows", opt.fillRows !== false);
        sig.showColumnHeader.value = opt.showColumnHeader;
        sig.showTopPanel.value = opt.showTopPanel;
        sig.showHeaderRow.value = opt.showHeaderRow;
        sig.showFooterRow.value = opt.showFooterRow;
    }

    private viewOnRowCountChanged() {
        this.updateRowCount();
        this.render();
    }

    private viewOnRowsChanged({ args }: { args: { rows: number[] } }) {
        this.invalidateRows(args.rows);
        this.render();
        this.updateGrandTotals();
    }

    private viewOnDataChanged() {
        this.invalidate();
        this.render();
    }

    private bindToData(): void {
        const view = this._data as IDataView;
        if (view) {
            const boundThis = bindThis(this);
            view.onRowCountChanged && view.onRowCountChanged.subscribe(boundThis.viewOnRowCountChanged);
            view.onRowsChanged && view.onRowsChanged.subscribe(boundThis.viewOnRowsChanged);
            view.onDataChanged && view.onDataChanged.subscribe(boundThis.viewOnDataChanged);
            this.bindGroupItemMetadataProvider();
        }
    }

    /**
     * Gives the data view the group item metadata provider the grid has, so that both use the same
     * instance. A provider is a grid plugin, which is how it gets the grid and reads its columns, so
     * the view doesn't need a reference to the grid.
     * @param plugin - The plugin that was just registered, if any.
     */
    private bindGroupItemMetadataProvider(plugin?: GridPlugin): void {
        const view = this._data as IDataView;
        if (!view?.setGroupItemMetadataProvider)
            return;

        const isProvider = (value: GridPlugin): value is GridPlugin & IGroupItemMetadataProvider =>
            typeof (value as unknown as IGroupItemMetadataProvider)?.getGroupRowMetadata === "function" &&
            typeof (value as unknown as IGroupItemMetadataProvider)?.getTotalsRowMetadata === "function";

        const provider = isProvider(plugin) ? plugin : this._plugins.find(isProvider);
        if (provider)
            view.setGroupItemMetadataProvider(provider);
    }

    private unbindFromData(): void {
        const view = this._data as IDataView;
        if (view) {
            view.onRowCountChanged && view.onRowCountChanged.unsubscribe(this.viewOnRowCountChanged);
            view.onRowsChanged && view.onRowsChanged.unsubscribe(this.viewOnRowsChanged);
            view.onDataChanged && view.onDataChanged.unsubscribe(this.viewOnDataChanged);
        }
    }

    /**
     * Replaces the data source and rebinds view events.
     * @param newData - New DataView or plain array.
     * @param scrollToTop - When `true`, scrolls to `y = 0`.
     */
    setData(newData: any, scrollToTop?: boolean): void {
        this.unbindFromData();
        this._data = newData;
        this.bindToData();
        this.invalidateAllRows();
        this.updateRowCount();
        if (scrollToTop) {
            this.scrollTo(0);
        }
    }

    /**
     * Returns the current data source (DataView or array).
     */
    getData(): any {
        return this._data;
    }

    /**
     * Returns view length (via `getLength()` when a DataView is attached).
     */
    getDataLength(): number {
        if ((this._data as IDataView).getLength) {
            return (this._data as IDataView).getLength();
        } else {
            return (this._data as TItem[]).length;
        }
    }

    private getDataLengthIncludingAddNew(): number {
        return this.getDataLength() + (!this._options.enableAddRow ? 0 :
            (!this._pagingActive || this._pagingIsLastPage ? 1 : 0));
    }

    /**
     * Returns the data item for a view row (group/totals rows may be `Group`/`IGroupTotals`).
     * @param row - View row index.
     */
    getDataItem(row: number): TItem {
        if ((this._data as IDataView).getItem) {
            return (this._data as IDataView).getItem(row);
        } else {
            return (this._data as TItem[])[row];
        }
    }

    /**
     * Returns the top panel container element.
     */
    getTopPanel(): HTMLElement {
        return this._refs.topPanel;
    }

    /**
     * Shows or hides the top panel.
     * @param visible - Whether to show.
     */
    setTopPanelVisibility(visible: boolean): void {
        if (!this._options.showTopPanel != !visible) {
            this._signals.showTopPanel.value = this._options.showTopPanel = !!visible;
            this.resizeCanvas();
        }
    }

    /**
     * Shows or hides column headers.
     * @param visible - Whether to show.
     */
    setColumnHeaderVisibility(visible: boolean): void {
        if (!this._options.showColumnHeader != !visible) {
            this._signals.showColumnHeader.value = this._options.showColumnHeader = !!visible;
            this.resizeCanvas();
        }
    }

    /**
     * Shows or hides the footer row and updates grand totals when becoming visible.
     * @param visible - Whether to show.
     */
    setFooterRowVisibility(visible: boolean): void {
        if (!this._options.showFooterRow != !visible) {
            this._signals.showFooterRow.value = this._options.showFooterRow = !!visible;
            visible && this.updateGrandTotals();
            this.resizeCanvas();
        }
    }

    /**
     * Shows or hides the grouping panel.
     * @param visible - Whether to show.
     */
    setGroupingPanelVisibility(visible: boolean): void {
        if (this._options.showGroupingPanel != visible) {
            this._options.showGroupingPanel = visible;
            this._groupingPanel && (this._groupingPanel.hidden = !visible);
            this.resizeCanvas();
        }
    }

    /**
     * Legacy alias for {@link SleekGrid.setGroupingPanelVisibility}.
     * @param visible - Whether to show.
     */
    setPreHeaderPanelVisibility(visible: boolean): void {
        this.setGroupingPanelVisibility(visible);
    }

    /**
     * Shows or hides the header row (filter row).
     * @param visible - Whether to show.
     */
    setHeaderRowVisibility(visible: boolean): void {
        if (!this._options.showHeaderRow != !visible) {
            this._signals.showHeaderRow.value = this._options.showHeaderRow = !!visible;
            this.resizeCanvas();
        }
    }

    /**
     * Returns the grid's container element.
     */
    getContainerNode(): HTMLElement {
        return this._container;
    }

    /**
     * Returns the unique CSS-namespace UID for this grid instance.
     */
    getUID(): string {
        return this._uid;
    }

    //////////////////////////////////////////////////////////////////////////////////////////////
    // Rendering / Scrolling

    /**
     * Returns the top of a row in pixels, where the grid places it in its canvas, which is not the row times the row height
     * when the grid has frozen rows, or is taller than a browser lets an element be and shows a part of its rows at a time.
     * @param row - The index of the row.
     */
    getRowTop(row: number): number {
        const { frozenTopLast, frozenBottomFirst } = this._refs;
        const rowHeight = this._options.rowHeight;
        if (row <= frozenTopLast)
            return rowHeight * row;

        if (row >= frozenBottomFirst)
            return rowHeight * (row - frozenBottomFirst);

        if (frozenTopLast >= 0)
            row -= (frozenTopLast + 1);

        return rowHeight * row - this._pageOffset;
    }

    private getRowFromPosition(y: number): number {
        return Math.floor((y + this._pageOffset) / this._options.rowHeight);
    }

    private scrollTo(y: number): void {
        const vpi = this._viewportInfo;
        y = Math.max(y, 0);
        // the scrollbar of a body scroller is under it, and not a part of its height
        y = Math.min(y, vpi.virtualHeight - Math.round(this.getScrollContainerY().clientHeight) +
            (!this._bodyScroller && (vpi.hasHScroll || this.hasPinnedCols()) ? this._scrollDims.height : 0));

        const oldOffset = this._pageOffset;

        this._page = Math.min(this._numberOfPages - 1, Math.floor(y / this._pageHeight));
        this._pageOffset = Math.round(this._page * this._jumpinessCoefficient);
        const newScrollTop = y - this._pageOffset;

        if (this._pageOffset != oldOffset) {
            const range = this.getVisibleRange(newScrollTop);
            this.cleanupRows(range);
            this.updateRowPositions();
        }

        if (this._scrollTopPrev != newScrollTop) {
            this._vScrollDir = (this._scrollTopPrev + oldOffset < newScrollTop + this._pageOffset) ? 1 : -1;
            this._scrollTopRendered = (this._scrollTop = this._scrollTopPrev = newScrollTop);
            this.getVScrollContainers().forEach(sc => sc.scrollTop = newScrollTop);
            this._trigger(this.onViewportChanged);
        }
    }

    /**
     * Resolves the formatter for a cell, accounting for row/column metadata,
     * `formatterFactory` and fallbacks (`defaultFormat`/`defaultFormatter`).
     * @param row - View row index.
     * @param column - Column definition.
     */
    getFormatter(row: number, column: Column<TItem>): ColumnFormat<TItem> {
        const view = this._data as IDataView;
        if (view.getItemMetadata) {
            const itemMetadata = view.getItemMetadata(row) as ItemMetadata;
            if (itemMetadata) {
                const colsMetadata = itemMetadata.columns;
                if (colsMetadata) {
                    const columnMetadata: ColumnMetadata = colsMetadata[column.id] || colsMetadata[this.getColumnIndex(column.id)];
                    if (columnMetadata) {
                        if (columnMetadata.format)
                            return columnMetadata.format;
                        if ((columnMetadata as any).formatter)
                            return convertCompatFormatter((columnMetadata as any).formatter);
                    }
                }
                if (itemMetadata.format)
                    return itemMetadata.format;
                if ((itemMetadata as any).formatter)
                    return convertCompatFormatter((itemMetadata as any).formatter);
            }
        }

        if (column.format)
            return column.format;

        if ((column as any).formatter)
            return convertCompatFormatter((column as any).formatter);

        const opt = this._options;

        const factory = opt.formatterFactory;
        if (factory) {
            if (factory.getFormat) {
                const format = factory.getFormat(column);
                if (format)
                    return format;
            }
            else if (factory.getFormatter) {
                const compat = factory.getFormatter(column);
                if (compat)
                    return convertCompatFormatter(compat);
            }
        }

        if (opt.defaultFormat)
            return opt.defaultFormat;

        if (opt.defaultFormatter)
            return convertCompatFormatter(opt.defaultFormatter);

        return defaultColumnFormat;
    }

    /**
     * Creates a {@link FormatterContext} for the given `row`/`cell`.
     * @param row - View row index.
     * @param cell - Cell/column index.
     */
    getFormatterContext(row: number, cell: number): FormatterContext {
        const column = this._cols[cell];
        const item = this.getDataItem(row);
        return formatterContext<TItem>({
            cell,
            column,
            grid: this,
            item,
            row,
            value: item ? this.getDataItemValueForColumn(item, column) : void 0
        });
    }

    /**
     * Resolves the group-totals formatter for a column (or its totals variant).
     * @param column - Column whose totals representation is needed.
     */
    getTotalsFormatter(column: Column<TItem>): ColumnFormat<TItem> {
        if (column.groupTotalsFormat)
            return column.groupTotalsFormat;

        if ((column as any).groupTotalsFormatter)
            return convertCompatFormatter((column as any).groupTotalsFormatter);

        const opt = this._options;
        if (opt.groupTotalsFormat)
            return opt.groupTotalsFormat;

        if ((opt as any).groupTotalsFormatter)
            return convertCompatFormatter((opt as any).groupTotalsFormatter);

        return null;
    }

    private getEditor(row: number, cell: number): EditorClass {
        const column = this._cols[cell];
        const itemMetadata = (this._data as IDataView).getItemMetadata?.(row) as ItemMetadata;
        const colsMetadata = itemMetadata && itemMetadata.columns;

        if (colsMetadata && colsMetadata[column.id] && colsMetadata[column.id].editor !== undefined) {
            return colsMetadata[column.id].editor;
        }
        if (colsMetadata && colsMetadata[cell] && colsMetadata[cell].editor !== undefined) {
            return colsMetadata[cell].editor;
        }

        return column.editor || (this._options.editorFactory && this._options.editorFactory.getEditor(column, row));
    }

    /**
     * Extracts the raw cell value for `columnDef` from `item` (or via
     * `dataItemColumnValueExtractor` when configured).
     * @param item - Row data item.
     * @param columnDef - Column definition.
     */
    getDataItemValueForColumn(item: TItem, columnDef: Column<TItem>): any {
        if (this._options.dataItemColumnValueExtractor)
            return this._options.dataItemColumnValueExtractor(item, columnDef);
        return (item as any)[columnDef.field];
    }

    private cleanupRows(rangeToKeep: ViewRange): void {
        let i: number;
        for (const x in this._rowsCache) {
            i = parseInt(x, 10);
            if (i !== this._activeRow && (i < rangeToKeep.top || i > rangeToKeep.bottom)
                && !this.isFrozenRow(i))
                this.removeRowFromCache(i);
        }

        this.startPostProcessingCleanup();
    }

    /**
     * Invalidates and re-renders the entire grid (rows and totals).
     */
    /**
     * Draws all the rows and cells before the page is printed, when there are no more of them than the printRowLimit
     * option and all of them are loaded, and no cell is being edited. Otherwise the printout has the rows that are shown.
     */
    protected beforePrint(): void {
        const limit = this._options.printRowLimit ?? 0;
        if (this._printRestore || limit <= 0 || !this._initialized || !this._container?.isConnected ||
            this.getEditorLock().isActive())
            return;

        const length = this.getDataLength();
        if (length > limit)
            return;
        // e.g. the rows of a virtual scroll view that are not loaded
        for (let i = 0; i < length; i++)
            if (this.getDataItem(i) == null)
                return;

        this._printRestore = { renderAllRows: this._options.renderAllRows, renderAllCells: this._options.renderAllCells };
        this._options.renderAllRows = true;
        this._options.renderAllCells = true;
        this._container.classList.add("sg-printing");
        this.invalidate();
    }

    /** Goes back to drawing the rows in the viewport after the page is printed. */
    protected afterPrint(): void {
        const restore = this._printRestore;
        if (!restore)
            return;
        this._printRestore = null;
        this._options.renderAllRows = restore.renderAllRows;
        this._options.renderAllCells = restore.renderAllCells;
        this._container?.classList.remove("sg-printing");
        if (this._initialized)
            this.invalidate();
    }

    invalidate(): void {
        this.updateRowCount();
        this.invalidateAllRows();
        this.render();
        this.updateGrandTotals();
    }

    /**
     * Invalidates all cached rows, forcing a full re-render of visible rows.
     */
    invalidateAllRows(): void {
        if (this._currentEditor && !this._keepEdit) {
            this.makeActiveCellNormal();
        }
        for (const x in this._rowsCache) {
            const row = parseInt(x, 10);
            if (!this.isKeptRow(row))
                this.removeRowFromCache(row);
            else
                this.updateOtherCells(row);
        }

        this.startPostProcessingCleanup();
    }

    /** Renders the cells of the row that is edited again, other than the one with the editor. */
    private updateOtherCells(row: number): void {
        this.ensureCellNodesInRowsCache(row);
        const nodes = this._rowsCache[row].cellNodesByColumnIdx;
        for (const x in nodes) {
            const cell = parseInt(x, 10);
            if (cell !== this._activeCell)
                this.updateCellWithFormatter(nodes[cell], row, cell);
        }
        this.invalidatePostProcessingResults(row);
    }

    /**
     * Ends an edit that would be kept, as the row of the cell has to be created again, e.g. in other panes. What is typed
     * is saved if it is valid.
     */
    private endKeptEdit(): void {
        if (!this._keepEdit || !this._currentEditor)
            return;
        // before the commit, as that may also render the rows
        this._keepEdit = false;
        this.prepareForOptionsChange();
        this.makeActiveCellNormal();
    }

    /** Runs an action that does not change the data, so that the cell that is edited stays so, with what is typed in it. */
    private keepingEdit(action: () => void): void {
        const keepEdit = this._keepEdit;
        this._keepEdit = !!this._currentEditor && this._activeRow < this.getDataLengthIncludingAddNew() &&
            this._refs.config.dataLength === this.getDataLength();
        try {
            action();
            // an editor that is not in the cell, e.g. a popup, follows it
            if (this._keepEdit && this._currentEditor?.position)
                this.handleActiveCellPositionChange();
        }
        finally {
            this._keepEdit = keepEdit;
        }
    }

    /** Whether a row is edited and stays so, see `resizeCanvas`. */
    private isKeptRow(row: number): boolean {
        return this._keepEdit && !!this._currentEditor && row === this._activeRow;
    }

    private queuePostProcessedRowForCleanup(cacheEntry: CachedRow, row: number): void {

        const postProcessedRow = this._postProcessedRows[row];
        if (!postProcessedRow)
            return;

        this._postProcessGroupId++;

        // store and detach node for later async cleanup
        for (const x in postProcessedRow) {
            const columnIdx = parseInt(x, 10);
            this._postProcessCleanupQueue.push({
                groupId: this._postProcessGroupId,
                cellNode: cacheEntry.cellNodesByColumnIdx[columnIdx | 0],
                columnIdx: columnIdx | 0,
                rowIdx: row
            });
        }

        this._postProcessCleanupQueue.push({
            groupId: this._postProcessGroupId,
            rowNodeS: cacheEntry.rowNodeS,
            rowNodeC: cacheEntry.rowNodeC,
            rowNodeE: cacheEntry.rowNodeE,
        });

        cacheEntry.rowNodeC?.remove();
        cacheEntry.rowNodeS?.remove();
        cacheEntry.rowNodeE?.remove();
    }

    private queuePostProcessedCellForCleanup(cellnode: HTMLElement, columnIdx: number, rowIdx: number): void {
        this._postProcessCleanupQueue.push({
            groupId: this._postProcessGroupId,
            cellNode: cellnode,
            columnIdx: columnIdx,
            rowIdx: rowIdx
        });
        cellnode.remove(); // cleanup should be handled by postprocess
    }

    /** Removes a row or cell after cleaning up its contents, other than the ones that are kept, see `keepNodeAttribute` */
    private removeContentNode(node: HTMLElement): void {
        if (!node)
            return;
        detachKeptNodes(node);
        this._removeNode(node);
    }

    /** Empties a cell after cleaning up its contents, other than the ones that are kept, see `keepNodeAttribute` */
    private emptyContentNode(node: HTMLElement): void {
        detachKeptNodes(node);
        this._emptyNode(node);
    }

    private removeRowFromCache(row: number): void {
        const cacheEntry = this._rowsCache[row];
        if (!cacheEntry) {
            return;
        }

        if (this._postCleanupActive && this._postProcessedRows[row]) {
            this.queuePostProcessedRowForCleanup(cacheEntry, row);
        }
        else {
            for (const node of [cacheEntry.rowNodeS, cacheEntry.rowNodeC, cacheEntry.rowNodeE]) {
                // only the elements of formatters and post renderers have something to clean up
                if (cacheEntry.hasContentNodes)
                    this.removeContentNode(node);
                else
                    node?.remove();
            }
        }

        delete this._rowsCache[row];
        delete this._postProcessedRows[row];
    }

    /**
     * Invalidates specific view rows so they are re-rendered.
     * @param rows - View row indices to invalidate.
     */
    invalidateRows(rows: number[]): void {
        let i, rl;
        if (!rows || !rows.length) {
            return;
        }
        this._vScrollDir = 0;
        for (i = 0, rl = rows.length; i < rl; i++) {
            if (this._currentEditor && this._activeRow === rows[i]) {
                this.makeActiveCellNormal();
            }
            if (this._rowsCache[rows[i]]) {
                this.removeRowFromCache(rows[i]);
            }
        }

        this.startPostProcessingCleanup();
    }

    /**
     * Invalidates a single view row.
     * @param row - View row index.
     */
    invalidateRow(row: number): void {
        this.invalidateRows([row]);
    }

    /**
     * Re-renders a single cell via the cell's formatter and invalidates async post results.
     * @param row - View row index.
     * @param cell - Cell/column index.
     */
    updateCell(row: number, cell: number): void {
        const cellNode = this.getCellNode(row, cell);
        if (!cellNode)
            return;

        if (this._currentEditor && this._activeRow === row && this._activeCell === cell) {
            this._currentEditor.loadValue(this.getDataItem(row));
        } else {
            this.updateCellWithFormatter(cellNode, row, cell);
            this.invalidatePostProcessingResults(row);
        }
    }

    private updateCellWithFormatter(cellNode: HTMLElement, row: number, cell: number): void {
        let fmtResult: FormatterResult;
        const ctx = this.getFormatterContext(row, cell);
        if (ctx.item) {
            fmtResult = this.getFormatter(row, ctx.column)(ctx);
        }
        this.emptyContentNode(cellNode);
        // sanitizes the result if it is rendered as HTML, and it is text otherwise
        applyFormatterResultToCellNode(ctx, fmtResult, cellNode);
        if (fmtResult instanceof Node && this._rowsCache[row])
            this._rowsCache[row].hasContentNodes = true;
    }

    /**
     * Re-renders all cells of the given row.
     * @param row - View row index.
     */
    updateRow(row: number): void {
        const cacheEntry = this._rowsCache[row];
        if (!cacheEntry) {
            return;
        }

        this.ensureCellNodesInRowsCache(row);

        const d = this.getDataItem(row);

        for (const x in cacheEntry.cellNodesByColumnIdx) {
            const cell = parseInt(x, 10);
            if (row === this._activeRow && cell === this._activeCell && this._currentEditor) {
                this._currentEditor.loadValue(d);
            }
            else {
                this.updateCellWithFormatter(cacheEntry.cellNodesByColumnIdx[cell], row, cell);
            }
        }

        this.invalidatePostProcessingResults(row);
    }

    private calcViewportSize(): void {
        const refs = this._refs;
        const vs = this._viewportInfo;
        // the width is measured first, as the pinned columns are limited by it and the bands are sized with it; otherwise
        // a size change, e.g. a grid that is shown again after it was hidden, would keep the bands of the old size
        vs.width = getInnerWidth(this._container);
        // the pinned columns are limited by the widths that the columns get in the new size, and not the ones before
        if (this._options.forceFitColumns && this._absoluteColMinWidth != null && vs.width > 0 && resolveForceFitLimits(this._options.forceFitLimits))
            this.fitColumns({ colsOnly: true });
        this.adjustPinnedColsLimit();
        this.updateBandCanvasWidths();
        vs.groupingPanelHeight = (this._options.groupingPanel && this._options.showGroupingPanel) ? this._groupingPanel?.offsetHeight || 0 : 0;
        vs.topPanelHeight = this._options.showTopPanel ? (refs.topPanel?.parentElement?.offsetHeight || 0) : 0;
        vs.headerRowHeight = this._options.showHeaderRow ? refs.main.headerRowCols?.parentElement?.offsetHeight || 0 : 0;
        vs.footerRowHeight = this._options.showFooterRow ? refs.main.footerRowCols?.parentElement?.offsetHeight || 0 : 0;
        vs.headerHeight = (this._options.showColumnHeader) ? refs.main.headerCols?.parentElement?.offsetHeight || 0 : 0;

        if (this._options.autoHeight) {
            vs.height = this._options.rowHeight * this.getDataLengthIncludingAddNew();
            if (this._refs.main.canvasWidth > vs.width) {
                vs.height += this._scrollDims.height;
            }
        } else {

            const style = getComputedStyle(this._container);
            vs.height =
                parsePx(style.height)
                - parsePx(style.paddingTop)
                - parsePx(style.paddingBottom)
                - vs.headerHeight
                - vs.topPanelHeight
                - vs.headerRowHeight
                - vs.footerRowHeight
                - vs.groupingPanelHeight;
        }

        vs.numVisibleRows = Math.ceil(vs.height / this._options.rowHeight);
        this._refs.config.frozenLimit = this._options.autoHeight ? 0 : Math.floor(vs.height / this._options.rowHeight) - 1;
    }

    /**
     * Recalculates viewport size and updates virtual height/scroll bounds.
     * Call when the container size changes externally.
     */
    resizeCanvas = (): void => {
        if (!this._initialized) {
            return;
        }

        // a new size does not change the data, so the cell that is edited stays so, with what is typed in it. The size is also
        // checked without a change of it, e.g. as a dialog that the editor opened is closed
        this.keepingEdit(() => this.resizeCanvasInternal());
    }

    private resizeCanvasInternal(): void {
        this.calcViewportSize();
        this.setPaneHeights();

        // measured again when it could not be before, and when the device pixel ratio changed, e.g. as the page is zoomed
        this._scrollDims = getScrollBarDimensions(!this._scrollDims || !this._scrollDims.width);

        if (this._options.forceFitColumns) {
            this.autosizeColumns();
        }

        this.updateRowCount();
        this.handleScroll();
        // Since the width has changed, force the render() to reevaluate virtually rendered cells.
        this._scrollLeftRendered = -1;
        this.render();
    }

    /**
     * Updates add-new-row paging state from a paging descriptor.
     * @param pagingInfo - Page size/num/totalPages.
     */
    updatePagingStatusFromView(pagingInfo: { pageSize: number, pageNum: number, totalPages: number }): void {
        this._pagingActive = (pagingInfo.pageSize !== 0);
        this._pagingIsLastPage = (pagingInfo.pageNum == pagingInfo.totalPages - 1);
    }

    /**
     * Returns the horizontal scroll container (main body viewport).
     */
    public getScrollContainerX(): HTMLElement {
        return this._refs.main.canvas.body.parentElement;
    }

    /**
     * Returns the vertical scroll container (main body viewport, or the body scroller, see the `bodyScroller` option).
     */
    public getScrollContainerY(): HTMLElement {
        return this._bodyScroller ?? this._refs.main.canvas.body.parentElement;
    }

    /** The elements that are scrolled vertically: the body panes, or the body scroller that has them. */
    private getVScrollContainers(): HTMLElement[] {
        return this._bodyScroller ? [this._bodyScroller] : getAllVScrollContainers(this._refs);
    }

    /**
     * Puts the body panes into one element that scrolls them vertically, see the `bodyScroller` option, with a
     * horizontal scrollbar for the main pane in a row of the container under it.
     */
    private createBodyScroller(): void {
        const viewports = this._mapBands(band => band.canvas.body?.parentElement);
        if (!viewports.length)
            return;

        const scroller = <div class="sg-body-scroller" /> as HTMLElement;
        viewports[0].before(scroller);
        scroller.append(...viewports);
        scroller.after(this._hbar = <div class="sg-hbar" hidden><div class="sg-hbar-content" /></div> as HTMLElement);
        this._bodyScroller = scroller;
        this._container.classList.add("sg-body-scroll");
    }

    /**
     * Recomputes virtual/real scroll heights, page offsets and active cell state
     * after row count or scrollbar visibility changes.
     */
    updateRowCount(): void {
        if (!this._initialized) {
            return;
        }

        const dataLengthIncludingAddNew = this.getDataLengthIncludingAddNew();
        const scrollCanvas = this._refs.main.canvas.body;
        const maxCssHeight = getMaxSupportedCssHeight();
        // the pages are of another size when the page is zoomed, and the place in the list should stay
        const oldPosition = this._maxCssHeight != null && this._maxCssHeight !== maxCssHeight ? this._scrollTop + this._pageOffset : null;
        this._maxCssHeight = maxCssHeight;
        const oldH = Math.round(parsePx(getComputedStyle(scrollCanvas).height));

        let numberOfRows = dataLengthIncludingAddNew + (this._options.leaveSpaceForNewRows ? this._viewportInfo.numVisibleRows - 1 : 0);
        this._refs.config.dataLength = this.getDataLength();
        const { frozenTopRows, frozenBottomRows } = this._refs;
        numberOfRows -= frozenTopRows + frozenBottomRows;

        const tempViewportH = Math.floor(parsePx(getComputedStyle(this.getScrollContainerY()).height));
        const vpi = this._viewportInfo;
        const oldViewportHasVScroll = vpi.hasVScroll;
        // with autoHeight, we do not need to accommodate the vertical scroll bar
        vpi.hasVScroll = !this._options.autoHeight && (numberOfRows * this._options.rowHeight > tempViewportH);
        // the end pane gets or loses the scrollbar, which its width includes
        if (oldViewportHasVScroll !== vpi.hasVScroll && this.updateEndPaneScrollbar())
            this.updateCanvasWidth(true);

        if (!this._keepEdit)
            this.makeActiveCellNormal();

        // remove the rows that are now outside of the data range
        // this helps avoid redundant calls to .removeRow() when the size of the data decreased by thousands of rows
        const l = dataLengthIncludingAddNew - 1;
        for (const x in this._rowsCache) {
            const i = parseInt(x, 10);
            if (i >= l && !this.isKeptRow(i)) {
                this.removeRowFromCache(i);
            }
        }

        this.startPostProcessingCleanup();

        // the rows fill the viewport at least, except with autoHeight, where the viewport gets the height of the rows, so it would
        // keep the one it had when there were more of them
        vpi.virtualHeight = this._options.autoHeight ? this._options.rowHeight * numberOfRows :
            Math.max(this._options.rowHeight * numberOfRows, Math.floor(tempViewportH - (this._bodyScroller ? 0 : this._scrollDims.height)));

        if (this._activeCellNode && this._activeRow > l) {
            this.resetActiveCell();
        }

        if (vpi.virtualHeight < maxCssHeight) {
            // just one page
            vpi.realScrollHeight = this._pageHeight = vpi.virtualHeight;
            this._numberOfPages = 1;
            this._jumpinessCoefficient = 0;
        } else {
            // break into pages
            vpi.realScrollHeight = maxCssHeight;
            this._pageHeight = vpi.realScrollHeight / 100;
            this._numberOfPages = Math.floor(vpi.virtualHeight / this._pageHeight);
            this._jumpinessCoefficient = (vpi.virtualHeight - vpi.realScrollHeight) / (this._numberOfPages - 1);
        }

        if (vpi.realScrollHeight !== oldH) {
            this.setVirtualHeight();
            this._scrollTop = this.getScrollContainerY().scrollTop;
        }

        const oldScrollTopInRange = (this._scrollTop + this._pageOffset <= vpi.virtualHeight - tempViewportH);

        if (oldPosition > 0) {
            this.scrollTo(oldPosition);
        } else if (vpi.virtualHeight == 0 || this._scrollTop == 0) {
            this._page = this._pageOffset = 0;
        } else if (oldScrollTopInRange) {
            // maintain virtual position
            this.scrollTo(this._scrollTop + this._pageOffset);
        } else {
            // scroll to bottom
            this.scrollTo(vpi.virtualHeight - tempViewportH);
        }

        // once, as the height that is read back may not change, e.g. without the stylesheet that applies the virtual height
        if (vpi.realScrollHeight != oldH && this._options.autoHeight && !this._autoHeightResizing) {
            this._autoHeightResizing = true;
            try {
                this.resizeCanvas();
            }
            finally {
                this._autoHeightResizing = false;
            }
        }

        if (this._options.forceFitColumns && oldViewportHasVScroll != vpi.hasVScroll) {
            this.autosizeColumns();
        }
        this.updateCanvasWidth(false);
    }

    private setPaneHeights() {
        const style = this._cssVarRules?.style ?? this._container.style;
        const { frozenTopRows, frozenBottomRows } = this._refs;
        const topHeight = frozenTopRows * this._options.rowHeight;
        const bottomHeight = frozenBottomRows * this._options.rowHeight;
        setStyleProp(style, '--sg-top-height', topHeight + "px");
        setStyleProp(style, '--sg-bottom-height', bottomHeight + "px");
        setStyleProp(style, '--sg-body-height', (this._viewportInfo.height - topHeight - bottomHeight) + "px");
        this.setVirtualHeight();
    }

    private setVirtualHeight() {
        const style = this._cssVarRules?.style ?? this._container.style;
        setStyleProp(style, '--sg-virtual-height', this._viewportInfo.realScrollHeight + "px");
    }

    /**
     * Returns the current visible viewport range.
     * @param viewportTop - Optional scroll top override.
     * @param viewportLeft - Optional scroll left override.
     */
    getViewport(viewportTop?: number, viewportLeft?: number): ViewRange {
        return this.getVisibleRange(viewportTop, viewportLeft);
    }

    /**
     * Returns the visible (clipped to viewport) range.
     * @param viewportTop - Optional scroll top override.
     * @param viewportLeft - Optional scroll left override.
     */
    getVisibleRange(viewportTop?: number, viewportLeft?: number): ViewRange {
        if (viewportTop == null) {
            viewportTop = this._scrollTop;
        }
        if (viewportLeft == null) {
            viewportLeft = this._scrollLeft;
        }
        if (this._options.rtl) {
            viewportLeft = Math.abs(viewportLeft);
        }
        return {
            top: this.getRowFromPosition(viewportTop),
            bottom: this.getRowFromPosition(viewportTop + this._viewportInfo.height) + 1,
            leftPx: viewportLeft,
            rightPx: viewportLeft + this._viewportInfo.width
        };
    }

    /**
     * Returns the rendered range including buffers (expanded beyond the viewport).
     * @param viewportTop - Optional scroll top override.
     * @param viewportLeft - Optional scroll left override.
     */
    getRenderedRange(viewportTop?: number, viewportLeft?: number): ViewRange {
        const range = this.getVisibleRange(viewportTop, viewportLeft);
        if (this._options.renderAllRows) {
            range.top = 0;
            range.bottom = this.getDataLengthIncludingAddNew() - 1;
        }
        else {
            const buffer = Math.round(this._viewportInfo.height / this._options.rowHeight);
            const minBuffer = this._options.minBuffer || 3;
            // at least the minimum buffer also in the direction of the scroll, e.g. for a tall row that takes more rows
            // than the viewport, see the minBuffer option
            const scrollBuffer = Math.max(buffer, minBuffer);
            if (this._vScrollDir == -1) {
                range.top -= scrollBuffer;
                range.bottom += minBuffer;
            } else if (this._vScrollDir == 1) {
                range.top -= minBuffer;
                range.bottom += scrollBuffer;
            } else {
                range.top -= minBuffer;
                range.bottom += minBuffer;
            }

            range.top = Math.max(0, range.top);
            range.bottom = Math.min(this.getDataLengthIncludingAddNew() - 1, range.bottom);
        }

        if (this._options.renderAllCells) {
            range.leftPx = 0;
            range.rightPx = this._refs.main.canvasWidth;
        }
        else {
            range.leftPx -= this._viewportInfo.width;
            range.rightPx += this._viewportInfo.width;

            range.leftPx = Math.max(0, range.leftPx);
            range.rightPx = Math.min(this._refs.main.canvasWidth, range.rightPx);
        }

        return range;
    }

    private ensureCellNodesInRowsCache(row: number): void {
        const cacheEntry = this._rowsCache[row];
        if (cacheEntry && cacheEntry.cellRenderQueue.length) {
            for (const rowNode of [cacheEntry.rowNodeE, cacheEntry.rowNodeC, cacheEntry.rowNodeS]) {
                let lastChild = rowNode?.lastElementChild;
                while (lastChild && cacheEntry.cellRenderQueue.length) {
                    if (lastChild.classList.contains("sg-fill")) {
                        lastChild = lastChild.previousElementSibling;
                        continue;
                    }
                    const columnIdx = cacheEntry.cellRenderQueue.pop();
                    const element = cacheEntry.cellRenderContent.pop();

                    cacheEntry.cellNodesByColumnIdx[columnIdx] = lastChild as HTMLElement;
                    if (element instanceof Node)
                        lastChild.appendChild(element);
                    lastChild = lastChild.previousElementSibling;
                }
            }
        }
    }

    private isFrozenRow(row: number): boolean {
        const { frozenTopLast, frozenBottomFirst } = this._refs;
        return row <= frozenTopLast || row >= frozenBottomFirst;
    }

    private cleanUpCells(rangeToKeep: ViewRange, row: number): void {
        if (this.isFrozenRow(row))
            return;

        const cacheEntry = this._rowsCache[row];

        // Remove cells outside the range.
        const cellsToRemove = [], { pinnedStartLast, pinnedEndFirst } = this._refs;
        for (const x in cacheEntry.cellNodesByColumnIdx) {

            const i = parseInt(x, 10);

            // Ignore frozen columns
            if (i <= pinnedStartLast || i >= pinnedEndFirst) {
                continue;
            }

            const colspan = cacheEntry.cellColSpans[i], cols = this._cols;
            if (this._colLeft[i] > rangeToKeep.rightPx || this._colRight[Math.min(cols.length - 1, i + colspan - 1)] < rangeToKeep.leftPx) {
                if (!(row == this._activeRow && i === this._activeCell)) {
                    cellsToRemove.push(i);
                }
            }
        }

        let cellToRemove, node;
        this._postProcessGroupId++;
        while ((cellToRemove = cellsToRemove.pop()) != null) {
            node = cacheEntry.cellNodesByColumnIdx[cellToRemove];

            if (this._postCleanupActive && this._postProcessedRows[row] && this._postProcessedRows[row][cellToRemove]) {
                this.queuePostProcessedCellForCleanup(node, cellToRemove, row);
            } else {
                this.removeContentNode(node);
            }

            delete cacheEntry.cellColSpans[cellToRemove];
            delete cacheEntry.cellNodesByColumnIdx[cellToRemove];
            if (this._postProcessedRows[row]) {
                delete this._postProcessedRows[row][cellToRemove];
            }
        }
    }

    private cleanUpAndRenderCells(range: ViewRange) {
        let cacheEntry;
        const processedRows = [];
        let cellsAdded;
        let colspan;
        const cols = this._cols;

        const args = this.createRowCellRenderArgs(null, -1); // cell != null indicates cell rendering mode

        for (let row = range.top, btm = range.bottom; row <= btm; row++) {
            args.cachedRow = cacheEntry = this._rowsCache[row];
            if (!cacheEntry) {
                continue;
            }

            // cellRenderQueue populated in renderRows() needs to be cleared first
            this.ensureCellNodesInRowsCache(row);

            this.cleanUpCells(range, row);

            // Render missing cells.
            cellsAdded = 0;

            const itemMetadata = (this._data as IDataView).getItemMetadata?.(row);
            const colsMetadata = itemMetadata && itemMetadata.columns;

            // TODO:  shorten this loop (index? heuristics? binary search?)
            for (let cell = 0, colCount = cols.length; cell < colCount; cell++) {
                // Cells to the right are outside the range.
                if (this._colLeft[cell] > range.rightPx) {
                    break;
                }

                // Already rendered.
                if ((colspan = cacheEntry.cellColSpans[cell]) != null) {
                    cell += (colspan > 1 ? colspan - 1 : 0);
                    continue;
                }

                let colMetadata: ColumnMetadata = null;
                colspan = 1;
                if (colsMetadata) {
                    colMetadata = colsMetadata[cols[cell].id] || colsMetadata[cell];
                    colspan = (colMetadata && colMetadata.colspan) || 1;
                    if (colspan === "*") {
                        colspan = colCount - cell;
                    }
                }

                if (args.colRight[Math.min(colCount - 1, cell + colspan - 1)] > range.leftPx) {
                    args.item = this.getDataItem(row);
                    args.row = row;
                    args.cell = cell;
                    args.colspan = colspan;
                    args.colMetadata = colMetadata;
                    renderCell(args);
                    cellsAdded++;
                }

                cell += (colspan > 1 ? colspan - 1 : 0);
            }

            if (cellsAdded) {
                processedRows.push(row);
            }
        }

        if (!args.sb.length) {
            return;
        }

        const x = document.createElement("div");
        x.innerHTML = args.sb.join("");

        let processedRow;
        let node: HTMLElement;
        const { pinnedStartLast, pinnedEndFirst } = args.frozenPinned;
        while ((processedRow = processedRows.pop()) != null) {
            cacheEntry = this._rowsCache[processedRow];
            let columnIdx;
            while ((columnIdx = cacheEntry.cellRenderQueue.pop()) != null) {
                const element = cacheEntry.cellRenderContent.pop();
                node = x.lastElementChild as HTMLElement;
                if (element instanceof Node) {
                    node.appendChild(element);
                    cacheEntry.hasContentNodes = true;
                }

                if (columnIdx <= pinnedStartLast) {
                    cacheEntry.rowNodeS.appendChild(node);
                } else if (pinnedEndFirst != Infinity && columnIdx >= pinnedEndFirst) {
                    cacheEntry.rowNodeE.appendChild(node);
                } else {
                    cacheEntry.rowNodeC.appendChild(node);
                }

                cacheEntry.cellNodesByColumnIdx[columnIdx] = node;
            }
        }
    }

    private createRowCellRenderArgs(row: number, cell: number): RowCellRenderArgs<TItem> {
        const rowRendering = cell == null;
        return {
            activeCell: this._activeCell,
            activeRow: this._activeRow,
            cellCssClasses: this._cellCssClasses,
            frozenPinned: this._refs,
            getRowTop: bindThis(this).getRowTop,
            grid: this,
            item: row != null ? this.getDataItem(row) : null,
            row: row,
            colLeft: this._colLeft,
            colRight: this._colRight,
            rtl: this._options.rtl,
            // row only args
            range: null,
            sbCenter: rowRendering ? [] : null,
            sbEnd: rowRendering ? [] : null,
            sbStart: rowRendering ? [] : null,
            // cell only args
            cachedRow: row != null ? this._rowsCache[row] : null,
            cell: cell,
            colMetadata: null,
            colspan: null,
            sb: rowRendering ? null : [],
        };
    }

    private renderRows(range: ViewRange): void {
        const args = this.createRowCellRenderArgs(null, null);
        args.range = range;
        const rows: number[] = [];
        let needToReselectCell = false;
        const { start, main, end, pinnedStartLast, pinnedEndFirst, frozenBottomFirst, frozenTopLast } = this._refs;
        const pinnedStart = pinnedStartLast >= 0;
        const pinnedEnd = pinnedEndFirst != Infinity;

        for (let row = range.top, rangeBottom = range.bottom; row <= rangeBottom; row++) {

            if (this._rowsCache[row] || (frozenBottomFirst != Infinity && row == this.getDataLength())) {
                continue;
            }

            rows.push(row);
            // Create an entry right away so that appendRowHtml() can
            // start populatating it.
            args.cachedRow = this._rowsCache[row] = {
                rowNodeS: null,
                rowNodeC: null,
                rowNodeE: null,
                cellColSpans: [],
                cellNodesByColumnIdx: [],
                cellRenderQueue: [],
                cellRenderContent: []
            };
            args.row = row;
            args.item = this.getDataItem(row);
            renderRow(args);
            if (this._activeCellNode && args.activeRow === row) {
                needToReselectCell = true;
            }
        }

        if (!rows.length) {
            return;
        }

        const s = document.createElement("div"), c = document.createElement("div"), e = document.createElement("div");
        s.innerHTML = args.sbStart.join(""); c.innerHTML = args.sbCenter.join(""); e.innerHTML = args.sbEnd.join("");

        for (const row of rows) {
            const cache = this._rowsCache[row];
            function append(canvas: GridBandRefs["canvas"], rowNode: HTMLElement) {
                canvas[row <= frozenTopLast ? "top" : row >= frozenBottomFirst ? "bottom" : "body"]?.appendChild(rowNode);
            }

            (cache.rowNodeS = s.firstElementChild as HTMLElement) && pinnedStart && append(start.canvas, cache.rowNodeS);
            (cache.rowNodeC = c.firstElementChild as HTMLElement) && append(main.canvas, cache.rowNodeC);
            (cache.rowNodeE = e.firstElementChild as HTMLElement) && pinnedEnd && append(end.canvas, cache.rowNodeE);
            const rowTop = args.getRowTop(row) + "px";
            cache.rowNodeS && (cache.rowNodeS.style.top = rowTop);
            cache.rowNodeC && (cache.rowNodeC.style.top = rowTop);
            cache.rowNodeE && (cache.rowNodeE.style.top = rowTop);
            if (row === this._hoverRow)
                this.toggleRowClass(row, "hover", true);
            if (cache.cellRenderContent.some(x => x instanceof Node)) {
                cache.hasContentNodes = true;
                this.ensureCellNodesInRowsCache(row);
            }
        }

        if (needToReselectCell) {
            this._activeCellNode = this.getCellNode(this._activeRow, this._activeCell);
        }
    }

    private startPostProcessing(): void {
        if (!this._postRenderActive) {
            return;
        }

        clearTimeout(this._hPostRender);

        if (this._options.asyncPostRenderDelay < 0) {
            this.asyncPostProcessRows();
        } else {
            this._hPostRender = setTimeout(bindThis(this).asyncPostProcessRows, this._options.asyncPostRenderDelay);
        }
    }

    private startPostProcessingCleanup(): void {
        if (!this._postCleanupActive) {
            return;
        }

        clearTimeout(this._hPostRenderCleanup);

        if (this._options.asyncPostCleanupDelay < 0) {
            this.asyncPostProcessCleanupRows();
        }
        else {
            this._hPostRenderCleanup = setTimeout(bindThis(this).asyncPostProcessCleanupRows, this._options.asyncPostCleanupDelay);
        }
    }

    private invalidatePostProcessingResults(row: number): void {
        if (this._options.enableAsyncPostRenderCleanup) {
            const postProcessed = this._postProcessedRows[row];
            if (postProcessed) {
                // change status of columns to be re-rendered
                for (const columnIdx in postProcessed) {
                    if (isPollutingKey(columnIdx)) continue;
                    postProcessed[columnIdx] = 'C';
                }
            }
        }
        else {
            delete this._postProcessedRows[row];
        }

        this._postProcessFromRow = Math.min(this._postProcessFromRow, row);
        this._postProcessToRow = Math.max(this._postProcessToRow, row);
        this.startPostProcessing();
    }

    private updateRowPositions(): void {
        for (const row in this._rowsCache) {
            const c = this._rowsCache[row];
            const p = this.getRowTop(parseInt(row, 10)) + "px";
            c.rowNodeS && (c.rowNodeS.style.top = p);
            c.rowNodeC && (c.rowNodeC.style.top = p);
            c.rowNodeE && (c.rowNodeE.style.top = p);
        }
    }

    private updateGrandTotals(): void {
        if (!this._options.showFooterRow || !this._initialized)
            return;

        let totals: IGroupTotals;
        if (this._data && (this._data as IDataView).getGrandTotals)
            totals = (this._data as IDataView).getGrandTotals();
        totals = totals ?? {};

        const cols = this._cols;
        for (const m of cols) {
            if (m.id != void 0) {
                const formatter = this.getTotalsFormatter(m);
                if (!formatter)
                    continue;
                const ctx = this.getFormatterContext(-1, -1);
                ctx.item = totals;
                ctx.column = m;
                ctx.purpose = "grand-totals";
                const fmtResult = formatter(ctx);
                // a column has no footer cell when its band has no footer row, e.g. while the grid is hidden, as a band
                // that is not laid out yet gives each column the footer cells of another one, if any
                const footerNode = this.getFooterRowColumn(m.id);
                if (!footerNode)
                    continue;
                this._emptyNode(footerNode);
                applyFormatterResultToCellNode(ctx, fmtResult, footerNode, contentOnly);
            }
        }
    }

    /**
     * Synchronously renders rows/cells for the current viewport, with throttling.
     * Coalesces calls via a pending `_hRender` timeout when scrolling fast.
     */
    public render(): void {
        if (!this._initialized) { return; }
        if (this._hRender) {
            clearTimeout(this._hRender);
        }
        const visible = this.getVisibleRange();
        const rendered = this.getRenderedRange();

        // remove rows no longer in the viewport
        this.cleanupRows(rendered);

        const { frozenTopLast, frozenBottomFirst } = this._refs;

        // add new rows & missing cells in existing rows
        if (this._scrollLeftRendered != this._scrollLeft) {
            if (frozenTopLast >= 0) {
                const renderedFrozenTop = Object.assign({}, rendered);
                renderedFrozenTop.top = 0;
                renderedFrozenTop.bottom = frozenTopLast;
                this.cleanUpAndRenderCells(renderedFrozenTop);
            }
            const dataLength = this.getDataLength();
            if (frozenBottomFirst != Infinity) {
                const renderedFrozenBottom = Object.assign({}, rendered);
                renderedFrozenBottom.top = frozenBottomFirst;
                renderedFrozenBottom.bottom = dataLength - 1;
                this.cleanUpAndRenderCells(renderedFrozenBottom);
            }

            this.cleanUpAndRenderCells(rendered);
        }

        // render missing rows
        this.renderRows(rendered);

        // render frozen rows, need to check if still required
        frozenTopLast >= 0 && this.renderRows({ top: 0, bottom: frozenTopLast, leftPx: rendered.leftPx, rightPx: rendered.rightPx });
        frozenBottomFirst != Infinity && this.renderRows({ top: frozenBottomFirst, bottom: this.getDataLength() - 1, leftPx: rendered.leftPx, rightPx: rendered.rightPx });

        this._postProcessFromRow = visible.top;
        this._postProcessToRow = Math.min(this.getDataLengthIncludingAddNew() - 1, visible.bottom);
        this.startPostProcessing();

        this._scrollTopRendered = this._scrollTop;
        this._scrollLeftRendered = this._scrollLeft;
        this._lastRenderTime = new Date().getTime();
        this._hRender = null;
    }

    /**
     * The scrollbar of the body scroller was scrolled, see the `bodyScroller` option, so the main pane is scrolled to
     * its position, and the headers with it in the same step. The scroll event of a position that the grid gave the
     * scrollbar itself is told by its value and left alone, as the main pane may have been scrolled further since. It
     * is not ignored for a time after a scroll, like the scroll events of the header and footer rows, which would
     * leave out most of the positions of a scrollbar that is dragged.
     */
    private handleHBarScroll = (): void => {
        const scrollLeft = this._hbar.scrollLeft;
        if (Math.abs(scrollLeft - this._hbarLeft) < 0.5)
            return;

        this._hbarLeft = scrollLeft;
        const scrollContainerX = this.getScrollContainerX();
        if (scrollContainerX.scrollLeft != scrollLeft) {
            scrollContainerX.scrollLeft = scrollLeft;
            this.handleScroll();
        }
    }

    /**
     * The wheel turned sideways, or with the shift key, over a pane of the pinned columns in a body scroller, which
     * scrolls the main pane horizontally.
     */
    private handlePinnedWheelX = (e: WheelEvent): void => {
        let delta = e.deltaX || (e.shiftKey ? e.deltaY : 0);
        if (!delta || (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)))
            return;

        // in lines or pages, and not pixels
        if (e.deltaMode === 1)
            delta *= 40;
        else if (e.deltaMode === 2)
            delta *= this.getScrollContainerX().clientWidth;

        const scrollContainerX = this.getScrollContainerX();
        const scrollLeft = scrollContainerX.scrollLeft;
        scrollContainerX.scrollLeft = scrollLeft + delta;
        if (scrollContainerX.scrollLeft !== scrollLeft)
            this.handleScroll();
    }

    private handleHeaderFooterRowScroll = (e: Event): void => {
        if (this._ignoreScrollUntil >= new Date().getTime())
            return;

        const scrollLeft = (e.target as HTMLElement).scrollLeft;
        // the position the grid gave the row itself, whose scroll event may come after that time, e.g. in a slow frame,
        // when the main pane is scrolled further already, and would be brought back by it
        if (Math.abs(scrollLeft - this._hSyncLeft) < 0.5)
            return;

        if (scrollLeft != this.getScrollContainerX().scrollLeft) {
            this.getScrollContainerX().scrollLeft = scrollLeft;
        }
    }

    private handleMouseWheel(e: MouseEvent & { axis: number; wheelDelta: number; wheelDeltaX: number; wheelDeltaY: number; HORIZONTAL_AXIS: number; }): void {
        e = (e as any).originalEvent || e;
        let delta = 0;
        let deltaX = 0;
        let deltaY = 0;

        if (e.wheelDelta) {
            delta = e.wheelDelta / 120;
        }
        if (e.detail) {
            delta = -e.detail / 3;
        }

        deltaY = delta;

        if (e.axis !== undefined && e.axis === e.HORIZONTAL_AXIS) {
            deltaY = 0;
            deltaX = -1 * delta;
        }

        if (e.wheelDeltaY !== undefined) {
            if (!e.wheelDeltaX && e.wheelDeltaY && e.shiftKey) {
                // some browsers (Chrome) only provide vertical wheel delta if shift is pressed
                deltaX = -1 * e.wheelDeltaY / 120;
                deltaY = 0;
            }
            else {
                deltaY = e.wheelDeltaY / 120;
            }
        }
        if (e.wheelDeltaX) {
            deltaX = -1 * e.wheelDeltaX / 120;
        }

        this._scrollTop = Math.max(0, this.getScrollContainerY().scrollTop - (deltaY * this._options.rowHeight));
        this._scrollLeft = this.getScrollContainerX().scrollLeft + (deltaX * 100);
        if (this.handleScroll({ isMouseWheel: true })) {
            e.preventDefault();
        }
    }

    private handleScroll(opt?: {
        isMouseWheel?: boolean,
        forceSync?: boolean,
    }) {
        if (!opt?.isMouseWheel) {
            this._scrollTop = this.getScrollContainerY().scrollTop;
            this._scrollLeft = this.getScrollContainerX().scrollLeft;
        }

        const vScrollDist = Math.abs(this._scrollTop - this._scrollTopPrev);
        const hScrollDist = Math.abs(this._scrollLeft - this._scrollLeftPrev);

        if (hScrollDist || vScrollDist)
            this._ignoreScrollUntil = new Date().getTime() + 100;

        if (hScrollDist || opt?.forceSync) {
            const scrollLeft = this._scrollLeftPrev = this._scrollLeft;
            this._hSyncLeft = scrollLeft;
            getAllHScrollContainers(this._refs).forEach(sc => sc.scrollLeft = scrollLeft);
            if (this._hbar && Math.abs(this._hbar.scrollLeft - scrollLeft) >= 0.5) {
                this._hbarLeft = scrollLeft;
                this._hbar.scrollLeft = scrollLeft;
            }
            this.updateScrollEdges();
        }

        const vpi = this._viewportInfo;

        if (vScrollDist || opt?.forceSync) {
            const scrollContainerY = this.getScrollContainerY();

            if (vScrollDist) {
                this._vScrollDir = this._scrollTopPrev < this._scrollTop ? 1 : -1;
                this._scrollTopPrev = this._scrollTop;

                if (opt?.isMouseWheel) {
                    scrollContainerY.scrollTop = this._scrollTop;
                }
            }

            this.getVScrollContainers().forEach(sc => sc !== scrollContainerY && (sc.scrollTop = this._scrollTop));

            if (vScrollDist) {
                // switch virtual pages if needed
                if (vScrollDist < this._viewportInfo.height) {
                    this.scrollTo(this._scrollTop + this._pageOffset);
                } else {
                    const oldOffset = this._pageOffset;
                    if (vpi.realScrollHeight == vpi.height) {
                        this._page = 0;
                    } else {
                        this._page = Math.min(this._numberOfPages - 1, Math.floor(this._scrollTop * ((vpi.virtualHeight - this._viewportInfo.height) / (vpi.realScrollHeight - this._viewportInfo.height)) * (1 / this._pageHeight)));
                    }
                    this._pageOffset = Math.round(this._page * this._jumpinessCoefficient);
                    if (oldOffset != this._pageOffset) {
                        this.invalidateAllRows();
                    }
                }
            }
        }

        if (hScrollDist || vScrollDist) {
            const wasScheduled = !!this._hRender;
            if (this._hRender) {
                clearTimeout(this._hRender);
            }

            if (Math.abs(this._scrollTopRendered - this._scrollTop) > 20 ||
                Math.abs(this._scrollLeftRendered - this._scrollLeft) > 20 ||
                wasScheduled) {
                if (this._options.forceSyncScrolling ||
                    (this._options.forceSyncScrollInterval &&
                        (this._lastRenderTime < new Date().getTime() - this._options.forceSyncScrollInterval))) {
                    this.render();
                } else {
                    this._hRender = setTimeout(bindThis(this).render, 50);
                }

                this._trigger(this.onViewportChanged);
            }
        }

        this._trigger(this.onScroll, { scrollLeft: this._scrollLeft, scrollTop: this._scrollTop });

        return !!(hScrollDist || vScrollDist);
    }

    private asyncPostProcessRows() {
        const dataLength = this.getDataLength();
        const cols = this._cols;
        while (this._postProcessFromRow <= this._postProcessToRow) {
            const row = (this._vScrollDir >= 0) ? this._postProcessFromRow++ : this._postProcessToRow--;
            const cacheEntry = this._rowsCache[row];
            if (!cacheEntry || row >= dataLength) {
                continue;
            }

            if (!this._postProcessedRows[row]) {
                this._postProcessedRows[row] = {};
            }

            this.ensureCellNodesInRowsCache(row);
            for (const x in cacheEntry.cellNodesByColumnIdx) {
                const columnIdx = parseInt(x, 10);

                const m = cols[columnIdx];
                const processedStatus = this._postProcessedRows[row][columnIdx]; // C=cleanup and re-render, R=render
                if (processedStatus !== 'R') {
                    if (m.asyncPostRender || m.asyncPostRenderCleanup) {
                        const node = cacheEntry.cellNodesByColumnIdx[columnIdx];
                        if (node) {
                            cacheEntry.hasContentNodes = true;
                            m.asyncPostRender && m.asyncPostRender(node, row, this.getDataItem(row), m, processedStatus === 'C');
                        }
                    }
                    this._postProcessedRows[row][columnIdx] = 'R';
                }
            }

            if (this._options.asyncPostRenderDelay >= 0) {
                this._hPostRender = setTimeout(bindThis(this).asyncPostProcessRows, this._options.asyncPostRenderDelay);
                return;
            }
        }
    }

    private asyncPostProcessCleanupRows(): void {
        const cols = this._cols;
        while (this._postProcessCleanupQueue?.length > 0) {
            const groupId = this._postProcessCleanupQueue[0].groupId;

            // loop through all queue members with this groupID
            while (this._postProcessCleanupQueue.length > 0 && this._postProcessCleanupQueue[0].groupId == groupId) {
                const entry = this._postProcessCleanupQueue.shift();
                this.removeContentNode(entry.rowNodeS);
                this.removeContentNode(entry.rowNodeC);
                this.removeContentNode(entry.rowNodeE);
                if (entry.cellNode != null) {
                    const column = cols[entry.columnIdx];
                    if (column && column.asyncPostRenderCleanup) {
                        column.asyncPostRenderCleanup(entry.cellNode, entry.rowIdx, column);
                    }
                    this.removeContentNode(entry.cellNode);
                }
            }

            // call this function again after the specified delay
            if (this._options.asyncPostRenderDelay >= 0) {
                this._hPostRenderCleanup = setTimeout(bindThis(this).asyncPostProcessCleanupRows, this._options.asyncPostCleanupDelay);
                return;
            }
        }
    }

    private updateCellCssStylesOnRenderedRows(addedHash: CellStylesHash, removedHash: CellStylesHash) {
        let node, columnId, addedRowHash, removedRowHash;
        for (const row in this._rowsCache) {
            removedRowHash = removedHash && removedHash[row];
            addedRowHash = addedHash && addedHash[row];

            if (removedRowHash) {
                for (columnId in removedRowHash) {
                    if (!addedRowHash || removedRowHash[columnId] != addedRowHash[columnId]) {
                        node = this.getCellNode(parseInt(row, 10), this.getColumnIndex(columnId));
                        if (node) {
                            const r = removedRowHash[columnId];
                            removeCssClass(node, r);
                        }
                    }
                }
            }

            if (addedRowHash) {
                for (columnId in addedRowHash) {
                    if (!removedRowHash || removedRowHash[columnId] != addedRowHash[columnId]) {
                        node = this.getCellNode(parseInt(row, 10), this.getColumnIndex(columnId));
                        if (node) {
                            const a = addedRowHash[columnId];
                            addCssClass(node, a);
                        }
                    }
                }
            }
        }
    }

    /**
     * Adds a per-cell CSS hash under `key` and applies it to rendered rows.
     * @param key - Namespace key.
     * @param hash - Hash of `row -> columnId -> cssClass`.
     */
    addCellCssStyles(key: string, hash: CellStylesHash): void {
        if (this._cellCssClasses[key]) {
            throw "addCellCssStyles: cell CSS hash with key '" + key + "' already exists.";
        }

        this._cellCssClasses[key] = hash;
        this.updateCellCssStylesOnRenderedRows(hash, null);

        this._trigger(this.onCellCssStylesChanged, { key: key, hash: hash });
    }

    /**
     * Removes styles previously added via {@link SleekGrid.addCellCssStyles}.
     * @param key - Namespace key.
     */
    removeCellCssStyles(key: string): void {
        if (!this._cellCssClasses[key]) {
            return;
        }

        this.updateCellCssStylesOnRenderedRows(null, this._cellCssClasses[key]);
        delete this._cellCssClasses[key];

        this._trigger(this.onCellCssStylesChanged, { key: key, hash: null });
    }

    /**
     * Replaces styles for `key` and notifies `onCellCssStylesChanged`.
     * @param key - Namespace key.
     * @param hash - New hash.
     */
    setCellCssStyles(key: string, hash: CellStylesHash): void {
        const prevHash = this._cellCssClasses[key];

        this._cellCssClasses[key] = hash;
        this.updateCellCssStylesOnRenderedRows(hash, prevHash);

        this._trigger(this.onCellCssStylesChanged, { key: key, hash: hash });
    }

    /**
     * Returns the hash for `key` as stored by `setCellCssStyles`/`addCellCssStyles`.
     * @param key - Namespace key.
     */
    getCellCssStyles(key: string): CellStylesHash {
        return this._cellCssClasses[key];
    }

    /**
     * Briefly toggles the `cellFlashingCssClass` on `row`/`cell` for animation.
     * @param row - View row index.
     * @param cell - Cell/column index.
     * @param speed - Millisecond interval between toggles.
     */
    flashCell(row: number, cell: number, speed?: number): void {
        speed = speed || 100;
        const klass = this._options.cellFlashingCssClass;
        const cellNode = this._rowsCache[row] && this.getCellNode(row, cell);
        if (!cellNode)
            return;

        const toggleCellClass = (times: number) => {
            if (!times) {
                return;
            }
            setTimeout(function () {
                cellNode.classList.toggle(klass);
                toggleCellClass(times - 1);
            }, speed);
        }
        toggleCellClass(4);
    }

    //////////////////////////////////////////////////////////////////////////////////////////////
    // Interactivity

    /** Whether an event comes from another grid in a cell of this one, e.g. in the details of a row */
    private isFromInnerGrid(e: Event): boolean {
        for (const el of getEventPath(e)) {
            if (el === this._container)
                return false;
            if (el.classList?.contains("slick-container"))
                return true;
        }
        return false;
    }

    private handleDragInit(e: UIEvent, dd: DragPosition): boolean {
        if (this.isFromInnerGrid(e))
            return false;

        const cell = this.getCellFromEvent(e);
        if (!cell || !this.cellExists(cell.row, cell.cell)) {
            return false;
        }

        // a press in the open editor is for placing the caret or selecting text, which a drag plugin would prevent
        if (this._currentEditor && this._activeCellNode?.contains(e.target as Node)) {
            return false;
        }

        const sge = this._trigger(this.onDragInit as any, dd, e);
        if (sge.isImmediatePropagationStopped()) {
            e.preventDefault();
            return sge.getReturnValue();
        }

        // if nobody claims to be handling drag'n'drop by stopping immediate propagation,
        // cancel out of it
        return false;
    }

    private handleDragStart(e: DragEvent, dd: DragPosition): boolean {
        // the cell that was pressed, as the first move may already be over another one
        const cell = this.getCellFromEvent({ target: (dd as DragItem).dragHandle ?? e.target });
        if (!cell || !this.cellExists(cell.row, cell.cell)) {
            return false;
        }

        const sge = this._trigger(this.onDragStart as any, dd, e);
        if (sge.isImmediatePropagationStopped()) {
            return true
        }

        return false;
    }

    private handleDrag(e: DragEvent, dd: DragPosition): any {
        const sge = this._trigger(this.onDrag as any, dd, e);
        return sge.getReturnValue();
    }

    private handleDragEnd(e: DragEvent, dd: DragPosition): void {
        this._trigger(this.onDragEnd as any, dd, e);
    }

    private handleKeyDown(e: KeyboardEvent): void {
        // the keys that choose a word while typing e.g. Japanese are not for the grid
        if ((e.isComposing ?? (e as any).originalEvent?.isComposing) || this.isFromInnerGrid(e))
            return;

        const sge = this._trigger(this.onKeyDown, { row: this._activeRow, cell: this._activeCell }, e);
        let handled = sge.isImmediatePropagationStopped();

        if (!handled) {
            if (!e.shiftKey && !e.altKey) {
                if (this._options.editable && this._currentEditor && this._currentEditor.keyCaptureList) {
                    if (this._currentEditor.keyCaptureList.indexOf((e as any).which) >= 0) {
                        return;
                    }
                }

                // with a row cursor there are no cells to go to the start or the end of, so Home and End go to
                // the first and the last row, as Ctrl+Home and Ctrl+End do
                const rowNavigation = this._options.enableCellNavigation === "row";
                if (e.key === "Home") {
                    if (e.ctrlKey || rowNavigation) {
                        this.navigateTop();
                        handled = true;
                    }
                    else
                        handled = this.navigateRowStart();
                }
                else if (e.key === "End") {
                    if (e.ctrlKey || rowNavigation) {
                        this.navigateBottom();
                        handled = true;
                    }
                    else
                        handled = this.navigateRowEnd();
                }
            }
        }

        if (!handled) {
            if (!e.shiftKey && !e.altKey && !e.ctrlKey) {

                if (this._options.editable && this._currentEditor && this._currentEditor.keyCaptureList) {
                    if (this._currentEditor.keyCaptureList.indexOf((e as any).which) >= 0) {
                        return;
                    }
                }

                if (e.key === "Esc" || e.key === "Escape") {
                    if (!this.getEditorLock().isActive()) {
                        return; // no editing mode to cancel, allow bubbling and default processing (exit without cancelling the event)
                    }
                    this.cancelEditAndSetFocus();
                    handled = true; // only the edit is cancelled, not e.g. a dialog containing the grid
                } else if (e.key === "PageDown") {
                    this.navigatePageDown();
                    handled = true;
                } else if (e.key === "PageUp") {
                    this.navigatePageUp();
                    handled = true;
                } else if (e.key === "Left" || e.key === "ArrowLeft") {
                    handled = this.navigateLeft();
                } else if (e.key === "Right" || e.key === "ArrowRight") {
                    handled = this.navigateRight();
                } else if (e.key === "Up" || e.key === "ArrowUp") {
                    handled = this.navigateUp();
                } else if (e.key === "Down" || e.key === "ArrowDown") {
                    handled = this.navigateDown();
                } else if (e.key === "Tab") {
                    if (this._options.enableTabKeyNavigation)
                        handled = this.navigateNext();
                } else if (e.key === "Enter") {
                    // a button, a link or a field of its own in a cell, e.g. a button of a formatter, does what Enter
                    // does on it, unless it is the editor of the cell
                    if (!this._currentEditor && (e.target as HTMLElement)?.closest?.(
                        "a[href], button, input, select, textarea, [contenteditable=true], [role=button], [role=link]"))
                        return;
                    if (this._options.editable) {
                        if (this._currentEditor) {
                            // adding new row
                            if (this._activeRow === this.getDataLength()) {
                                this.navigateDown();
                            } else {
                                this.commitEditAndSetFocus();
                            }
                        } else {
                            if (this.getEditorLock().commitCurrentEdit()) {
                                this.makeActiveCellEditable();
                            }
                        }
                    }
                    handled = true;
                }
            } else if (e.key === "Tab" && e.shiftKey && !e.ctrlKey && !e.altKey) {
                if (this._options.enableTabKeyNavigation)
                    handled = this.navigatePrev();
            }
        }

        if (handled) {
            // the event has been handled so don't let parent element (bubbling/propagation) or browser (default) handle it
            e.stopPropagation();
            e.preventDefault();
            try {
                (e as any).originalEvent && ((e as any).originalEvent.keyCode = 0); // prevent default behaviour for special keys in IE browsers (F3, F5, etc.)
            }
            // ignore exceptions - setting the original event's keycode throws access denied exception for "Ctrl"
            // (hitting control key only, nothing else), "Shift" (maybe others)
            catch (error) {
            }
        }
    }

    private getTextSelection() {
        let selection = null;

        if (window.getSelection && window.getSelection().rangeCount > 0) {
            selection = window.getSelection().getRangeAt(0);
        }

        return selection;
    }

    private setTextSelection(selection: Range) {
        if (window.getSelection && selection) {
            const target = window.getSelection();
            target.removeAllRanges();
            target.addRange(selection);
        }
    }

    private handleClick(e: MouseEvent): void {
        // the inner grid has the focus and the active cell, but the click is still in a cell of this one
        const inner = this.isFromInnerGrid(e);
        if (!this._currentEditor && !inner) {
            // if this click resulted in some cell child node getting focus,
            // don't steal it back - keyboard events will still bubble up
            // IE9+ seems to default DIVs to tabIndex=0 instead of -1, so check for cell clicks directly.
            if (e.target != document.activeElement || (e.target as HTMLElement)?.classList?.contains?.("slick-cell")) {
                const selection = this.getTextSelection();
                this.setFocus();
                if (selection && this._options.enableTextSelectionOnCells) {
                    this.setTextSelection(selection);
                }
            }
        }

        const cell = this.getCellFromEvent(e as any);
        if (!cell || (this._currentEditor != null && this._activeRow == cell.row && this._activeCell == cell.cell)) {
            return;
        }

        const sge = this._trigger(this.onClick, { row: cell.row, cell: cell.cell }, e);
        if (sge.isImmediatePropagationStopped()) {
            return;
        }

        if (!inner && this.canCellBeActive(cell.row, cell.cell)) {
            if (!this.getEditorLock().isActive() || this.getEditorLock().commitCurrentEdit()) {

                const preClickModeOn = (e.target && (e.target as HTMLElement).classList.contains(preClickClassName));
                const column = this._cols[cell.cell];
                const suppressActiveCellChangedEvent = !!(this._options.editable && column && column.editor && this._options.suppressActiveCellChangeOnEdit);
                this.setActiveCellInternal(this.getCellNode(cell.row, cell.cell), null, preClickModeOn, suppressActiveCellChangedEvent, e);
            }
        }
    }

    private handleContextMenu(e: MouseEvent): void {
        const cellEl = (e.target as HTMLElement).closest(".slick-cell");
        if (!cellEl) {
            return;
        }

        // are we editing this cell?
        if (this._activeCellNode === cellEl && this._currentEditor != null) {
            return;
        }

        this._trigger(this.onContextMenu, {}, e);
    }

    private handleDblClick(e: MouseEvent): void {
        const cell = this.getCellFromEvent(e as any);
        if (!cell || (this._currentEditor != null && this._activeRow == cell.row && this._activeCell == cell.cell)) {
            return;
        }

        const sge = this._trigger(this.onDblClick, { row: cell.row, cell: cell.cell }, e);
        if (sge.isImmediatePropagationStopped()) {
            return;
        }

        if (this._options.editable && !this.isFromInnerGrid(e)) {
            this.gotoCell(cell.row, cell.cell, true);
        }
    }

    private handleHeaderMouseEnter(e: Event): void {
        const header = (e.target as Element)?.closest?.(".slick-header-column");
        const column = this.getColumnFromNode(header);
        column && this._trigger(this.onHeaderMouseEnter, { column }, e);
    }

    private handleHeaderMouseLeave(e: Event): void {
        const header = (e.target as Element)?.closest?.(".slick-header-column");
        const column = this.getColumnFromNode(header);
        column && this._trigger(this.onHeaderMouseLeave, { column }, e);
    }

    private handleHeaderContextMenu(e: MouseEvent): void {
        const header = (e.target as Element)?.closest?.(".slick-header-column");
        const column = this.getColumnFromNode(header);
        column && this._trigger(this.onHeaderContextMenu, { column }, e);
    }

    private handleHeaderClick(e: MouseEvent): void {
        const header = (e.target as Element)?.closest?.(".slick-header-column");
        const column = this.getColumnFromNode(header);
        column && this._trigger(this.onHeaderClick, { column: column }, e);
    }

    private handleMouseEnter(e: Event): void {
        if (this.isFromInnerGrid(e))
            return;
        this._trigger(this.onMouseEnter, {}, e);
    }

    private handleMouseLeave(e: Event): void {
        if (this.isFromInnerGrid(e))
            return;
        this._trigger(this.onMouseLeave, {}, e);
    }

    private handleRowMouseOver(e: MouseEvent): void {
        const rowNode = (e.target as HTMLElement)?.closest?.(".slick-row") as HTMLElement;
        const row = rowNode?.parentElement === e.currentTarget ? parseInt(rowNode.dataset.row, 10) : NaN;
        this.setHoverRow(isNaN(row) ? null : row);
    }

    /**
     * Marks the row under the mouse with the "hover" class, on its row nodes in all the panes, so a hover style
     * covers the whole row when some columns are pinned, which a :hover selector can't do as each pane has its own
     * node for the row.
     */
    private setHoverRow(row: number): void {
        if (row === this._hoverRow)
            return;
        this.toggleRowClass(this._hoverRow, "hover", false);
        this._hoverRow = row;
        this.toggleRowClass(row, "hover", true);
    }

    private toggleRowClass(row: number, cssClass: string, add: boolean): void {
        const c = row != null ? this._rowsCache[row] : null;
        if (!c)
            return;
        c.rowNodeS?.classList.toggle(cssClass, add);
        c.rowNodeC?.classList.toggle(cssClass, add);
        c.rowNodeE?.classList.toggle(cssClass, add);
    }

    private cellExists(row: number, cell: number): boolean {
        return !(row < 0 || row >= this.getDataLength() || cell < 0 || cell >= this._cols.length);
    }

    /**
     * Resolves a `row`/`cell` for the given content-space point.
     * @param x - Horizontal pixel offset from the canvas origin.
     * @param y - Vertical pixel offset.
     */
    getCellFromPoint(x: number, y: number): { row: number; cell: number; } {
        const row = this.getRowFromPosition(y);
        let cell = 0;
        const cols = this._cols;
        let w = 0;
        for (let i = 0; i < cols.length && w < x; i++) {
            w += cols[i].width;
            cell++;
        }

        if (cell < 0) {
            cell = 0;
        }

        return { row: row, cell: cell - 1 };
    }

    /**
     * Reads the column index from a cell's `data-c` or legacy `.l#` class.
     * @param cellNode - Cell element.
     */
    getCellFromNode(cellNode: Element): number {
        if (cellNode == null)
            return null;

        const c = (cellNode as HTMLElement).dataset.c;
        if (c != null)
            return parseInt(c, 10);

        // read column number from .l<columnNumber> CSS class
        const cls = /\sl(\d+)\s/.exec(' ' + cellNode.className + ' ');
        if (!cls) {
            return null;
        }
        return parseInt(cls[1], 10);
    }

    /**
     * Resolves the column definition from a cell's node.
     * @param cellNode - Cell element.
     */
    getColumnFromNode(cellNode: Element): Column<TItem> {
        if (cellNode == null)
            return null;

        const cell = this.getCellFromNode(cellNode);
        if (cell === null && this._jQuery)
            return this._jQuery(cell).data("column") as Column<TItem>;

        return this._cols[cell];
    }

    /**
     * Resolves the view row index from a row node (`data-row` or cache).
     * @param rowNode - Row element.
     */
    getRowFromNode(rowNode: Element): number {
        if (rowNode != null) {
            const srow = (rowNode as HTMLElement).dataset?.row;
            if (srow != null)
                return parseInt(srow, 10);
            for (const row in this._rowsCache) {
                const c = this._rowsCache[row];
                if (c.rowNodeS === rowNode || c.rowNodeC === rowNode || c.rowNodeE === rowNode)
                    return parseInt(row, 10);
            }
        }
        return null;
    }

    /**
     * Resolves `row`/`cell` for an event targeting a cell. For an event in another grid that is inside a cell of this
     * one, it is the cell of this grid.
     * @param e - DOM event whose `target` lies inside the desired cell.
     */
    getCellFromEvent(e: any): { row: number; cell: number; } {
        let row, cell;
        let cellEl: HTMLElement;
        for (const el of getEventPath(e)) {
            if (el === this._container)
                break;
            if (el.classList?.contains("slick-container"))
                cellEl = null; // it was a cell of a grid in a cell
            else if (!cellEl && el.classList?.contains("slick-cell"))
                cellEl = el;
        }
        if (!cellEl) {
            return null;
        }

        row = this.getRowFromNode(cellEl.parentElement);
        cell = this.getCellFromNode(cellEl);

        if (row == null || cell == null) {
            return null;
        } else {
            return {
                "row": row,
                "cell": cell
            };
        }
    }

    /**
     * Returns the pixel bounds of a cell's box in canvas coordinates.
     * @param row - Row index.
     * @param cell - Cell index.
     */
    getCellNodeBox(row: number, cell: number): { top: number; right: number; bottom: number; left: number; } {
        if (!this.cellExists(row, cell)) {
            return null;
        }

        const cols = this._cols;
        const y1 = this.getRowTop(row);
        const y2 = y1 + this._options.rowHeight - 1;
        let x1 = 0;
        // each of the pinned bands has a canvas of its own
        for (let i = this.getBandRefsForCell(cell).cellOffset; i < cell; i++) {
            x1 += cols[i].width;
        }
        const x2 = x1 + cols[cell].width;

        return this._options.rtl ? {
            top: y1,
            right: x1,
            bottom: y2,
            left: x2
        } : {
            top: y1,
            left: x1,
            bottom: y2,
            right: x2
        }
    }

    //////////////////////////////////////////////////////////////////////////////////////////////
    // Cell switching

    /**
     * Clears the currently active cell (without scrolling).
     */
    resetActiveCell(): void {
        this.setActiveCellInternal(null, false);
    }

    /**
     * Focuses the active focus sink so subsequent keystrokes reach the grid.
     */
    focus(): void {
        this.setFocus();
    }

    private setFocus(): void {
        if (this._tabbingDirection == -1) {
            this._focusSink1.focus();
        } else {
            this._focusSink2.focus();
        }
    }

    /**
     * Ensures `row`/`cell` is visible, paging when needed.
     * @param row - Target view row.
     * @param cell - Target cell.
     * @param doPaging - When `true`, pages before scrolling.
     */
    scrollCellIntoView(row: number, cell: number, doPaging?: boolean): void {
        this.scrollRowIntoView(row, doPaging);
        const { pinnedStartLast, pinnedEndFirst } = this._refs;

        if (cell <= pinnedStartLast || cell >= pinnedEndFirst)
            return;

        const colspan = this.getColspan(row, cell);
        this.internalScrollColumnIntoView(this._colLeft[cell], this._colRight[cell + (colspan > 1 ? colspan - 1 : 0)]);
    }

    /**
     * Horizontally scrolls `cell` into view.
     * @param cell - Target visible cell index.
     */
    scrollColumnIntoView(cell: number): void {
        const { pinnedStartLast, pinnedEndFirst } = this._refs;
        if (cell <= pinnedStartLast || cell >= pinnedEndFirst)
            return;

        this.internalScrollColumnIntoView(this._colLeft[cell], this._colRight[cell]);
    }

    private internalScrollColumnIntoView(left: number, right: number): void {

        // from the start of the columns, as the browser counts it with a minus right to left
        const scrollStart = Math.abs(this._scrollLeft);
        const scrollRight = scrollStart + parsePx(getComputedStyle(this.getScrollContainerX()).width) -
            (this._viewportInfo.hasVScroll ? this._scrollDims.width : 0);

        let target;
        if (left < scrollStart)
            target = left;
        else if (right > scrollRight)
            target = Math.min(left, right - this.getScrollContainerX().clientWidth);
        else
            return;

        this.getScrollContainerX().scrollLeft = this._options.rtl ? -target : target;
        this.handleScroll();
        this.render();
    }

    private setActiveCellInternal(newCell: HTMLElement, opt_editMode?: boolean, preClickModeOn?: boolean, suppressActiveCellChangedEvent?: boolean, e?: any): void {
        if (this._activeCellNode) {
            this.makeActiveCellNormal();
            this._activeCellNode.classList.remove("active");
            const c = this._rowsCache[this._activeRow];
            if (c) {
                c.rowNodeS && c.rowNodeS.classList.remove("active");
                c.rowNodeC && c.rowNodeC.classList.remove("active");
                c.rowNodeE && c.rowNodeE.classList.remove("active");
            }
        }

        this._activeCellNode = newCell;

        if (this._activeCellNode) {
            this._activeRow = this.getRowFromNode(this._activeCellNode.parentElement);
            this._activeCell = this._activePosX = this.getCellFromNode(this._activeCellNode);

            if (this._options.showCellSelection) {
                this._activeCellNode.classList.add("active");
                const c = this._rowsCache[this._activeRow];
                if (c) {
                    c.rowNodeS?.classList.add("active");
                    c.rowNodeC?.classList.add("active");
                    c.rowNodeE?.classList.add("active");
                }
            }

            if (opt_editMode == null) {
                opt_editMode = (this._activeRow == this.getDataLength()) || this._options.autoEdit;
            }

            if (this._options.editable && opt_editMode && this.isCellPotentiallyEditable(this._activeRow, this._activeCell)) {
                clearTimeout(this._hEditorLoader);

                if (this._options.asyncEditorLoading) {
                    this._hEditorLoader = setTimeout(() => {
                        this.makeActiveCellEditable(undefined, preClickModeOn, e);
                    }, this._options.asyncEditorLoadDelay);
                } else {
                    this.makeActiveCellEditable(undefined, preClickModeOn, e);
                }
            }
        } else {
            this._activeRow = this._activeCell = null;
        }

        if (!suppressActiveCellChangedEvent) {
            this._trigger(this.onActiveCellChanged, this.getActiveCell() as ArgsCell);
        }
    }

    /**
     * Clears any active text selection, handling IE `selection` when present.
     */
    clearTextSelection(): void {
        if ((document as any).selection && (document as any).selection.empty) {
            try {
                //IE fails here if selected element is not in dom
                (document as any).selection.empty();
            } catch (e) { }
        } else if (window.getSelection) {
            const sel = window.getSelection();
            if (sel && sel.removeAllRanges) {
                sel.removeAllRanges();
            }
        }
    }

    /**
     * Whether a cell can be edited now: the grid is `editable`, and there is an editor for the cell, which the editor factory may
     * only give for some rows. A handler of `onBeforeEditCell` can still cancel it.
     * @param row - Row index.
     * @param cell - Visible column index.
     */
    isCellEditable(row: number, cell: number): boolean {
        return !!this._options.editable && row >= 0 && !!this._cols[cell] && this.isCellPotentiallyEditable(row, cell);
    }

    private isCellPotentiallyEditable(row: number, cell: number): boolean {
        const dataLength = this.getDataLength();
        // is the data for this row loaded?
        if (row < dataLength && !this.getDataItem(row)) {
            return false;
        }

        // are we in the Add New row?  can we create new from this cell?
        if (this._cols[cell].cannotTriggerInsert && row >= dataLength) {
            return false;
        }

        // does this cell have an editor?
        if (!this.getEditor(row, cell)) {
            return false;
        }

        return true;
    }

    private makeActiveCellNormal(): void {
        if (!this._currentEditor) {
            return;
        }
        this._trigger(this.onBeforeCellEditorDestroy, { editor: this._currentEditor });
        this._currentEditor.destroy();
        this._currentEditor = null;

        if (this._activeCellNode) {
            this._activeCellNode.classList.remove("editable", "invalid");
            this.updateCellWithFormatter(this._activeCellNode, this._activeRow, this._activeCell);
            this.invalidatePostProcessingResults(this._activeRow);
        }

        // if there previously was text selected on a page (such as selected text in the edit cell just removed),
        // IE can't set focus to anything else correctly
        if (navigator.userAgent.toLowerCase().match(/msie/)) {
            this.clearTextSelection();
        }

        this.getEditorLock().deactivate(this._editController);
    }

    /**
     * Forces the active cell into edit mode (or keeps it active) using `editor` when provided.
     * @param editor - Optional editor class override.
     */
    editActiveCell(editor?: EditorClass): void {
        this.makeActiveCellEditable(editor);
    }

    private makeActiveCellEditable(editor?: EditorClass, preClickModeOn?: boolean, e?: any): void {
        if (!this._activeCellNode) {
            return;
        }
        if (!this._options.editable) {
            throw "Grid : makeActiveCellEditable : should never get called when options.editable is false";
        }

        // cancel pending async call if there is one
        clearTimeout(this._hEditorLoader);

        if (this._currentEditor) {
            // it is edited already, so only another editor needs a new one
            if (!editor) {
                this._currentEditor.focus?.();
                return;
            }
            if (!this.getEditorLock().commitCurrentEdit() || !this._activeCellNode)
                return;
        }

        if (!this.isCellPotentiallyEditable(this._activeRow, this._activeCell)) {
            return;
        }

        const columnDef = this._cols[this._activeCell];
        const item = this.getDataItem(this._activeRow);

        const sge = this._trigger(this.onBeforeEditCell, { row: this._activeRow, cell: this._activeCell, item: item, column: columnDef });
        if (sge.isDefaultPrevented() ||
            sge.getReturnValue() === false) {
            this.setFocus();
            return;
        }

        this.getEditorLock().activate(this._editController);
        this._activeCellNode.classList.add("editable");

        const useEditor = editor || this.getEditor(this._activeRow, this._activeCell);

        // don't clear the cell if a custom editor is passed through
        if (!editor && !useEditor.suppressClearOnEdit) {
            this.emptyContentNode(this._activeCellNode);
        }

        const itemMetadata = (this._data as IDataView).getItemMetadata?.(this._activeRow) as ItemMetadata;
        const colsMetadata = itemMetadata && itemMetadata.columns;
        const columnMetadata = colsMetadata && (colsMetadata[columnDef.id] || colsMetadata[this._activeCell]);

        const boundThis = bindThis(this);
        this._currentEditor = new useEditor({
            grid: this,
            gridPosition: absBox(this._container),
            position: absBox(this._activeCellNode),
            container: this._activeCellNode,
            column: columnDef,
            columnMetaData: columnMetadata,
            item: item || {},
            event: e,
            editorCellNavOnLRKeys: this._options.editorCellNavOnLRKeys,
            commitChanges: boundThis.commitEditAndSetFocus,
            cancelChanges: boundThis.cancelEditAndSetFocus
        });

        if (item) {
            this._currentEditor.loadValue(item);
            if (preClickModeOn && this._currentEditor.preClick) {
                this._currentEditor.preClick();
            }
        }

        this._serializedEditorValue = this._currentEditor.serializeValue();

        if (this._currentEditor.position) {
            this.handleActiveCellPositionChange();
        }
    }

    private commitEditAndSetFocus(): void {
        // if the commit fails, it would do so due to a validation error
        // if so, do not steal the focus from the editor
        if (this.getEditorLock().commitCurrentEdit()) {
            this.setFocus();
            if (this._options.autoEdit) {
                this.navigateDown();
            }
        }
    }

    private cancelEditAndSetFocus(): void {
        if (this.getEditorLock().cancelCurrentEdit()) {
            this.setFocus();
        }
    }

    private getActiveCellPosition(): Position {
        return absBox(this._activeCellNode);
    }

    /**
     * Returns the absolute box of the grid container (for editor positioning).
     */
    getGridPosition(): Position {
        return absBox(this._container);
    }

    private handleActiveCellPositionChange = (): void => {
        if (!this._activeCellNode) {
            return;
        }

        this._trigger(this.onActiveCellPositionChanged, {});

        if (this._currentEditor) {
            const cellBox = this.getActiveCellPosition();
            if (this._currentEditor.show && this._currentEditor.hide) {
                if (!cellBox.visible) {
                    this._currentEditor.hide();
                } else {
                    this._currentEditor.show();
                }
            }

            if (this._currentEditor.position) {
                this._currentEditor.position(cellBox);
            }
        }
    }

    /**
     * Returns the currently active editor, if any.
     */
    getCellEditor(): Editor {
        return this._currentEditor;
    }

    /**
     * Returns the active `row`/`cell`, or `null` when none is active.
     */
    getActiveCell(): RowCell {
        if (!this._activeCellNode) {
            return null;
        } else {
            return { row: this._activeRow, cell: this._activeCell };
        }
    }

    /**
     * Returns the DOM node for the active cell, or `null`.
     */
    getActiveCellNode(): HTMLElement {
        return this._activeCellNode;
    }

    /**
     * Scrolls the active cell into view if one exists.
     */
    scrollActiveCellIntoView(): void {
        if (this._activeRow != null && this._activeCell != null) {
            this.scrollCellIntoView(this._activeRow, this._activeCell);
        }
    }

    /**
     * Vertically scrolls `row` into view (pads for frozen rows).
     * @param row - View row index.
     * @param doPaging - When `true`, page-bumps instead of minimal scroll.
     */
    scrollRowIntoView(row: number, doPaging?: boolean): void {

        if (!this.isFrozenRow(row)) {

            const viewportScrollH = Math.round(parsePx(getComputedStyle(this.getScrollContainerY()).height));

            // the rows that are frozen at the top have a pane of their own, see getRowTop
            const rowNumber = row - this._refs.frozenTopRows;

            const rowAtTop = rowNumber * this._options.rowHeight;
            const rowAtBottom = (rowNumber + 1) * this._options.rowHeight
                - viewportScrollH
                + (!this._bodyScroller && this._viewportInfo.hasHScroll ? this._scrollDims.height : 0);

            // need to page down?
            if ((rowNumber + 1) * this._options.rowHeight > this._scrollTop + viewportScrollH + this._pageOffset) {
                this.scrollTo(doPaging ? rowAtTop : rowAtBottom);
                this.render();
            }
            // or page up?
            else if (rowNumber * this._options.rowHeight < this._scrollTop + this._pageOffset) {
                this.scrollTo(doPaging ? rowAtBottom : rowAtTop);
                this.render();
            }
        }
    }

    /**
     * Scrolls so that `row` is at the top of the viewport.
     * @param row - Target row.
     */
    scrollRowToTop(row: number): void {
        // the rows that are frozen at the top have a pane of their own, see getRowTop
        this.scrollTo((row - this._refs.frozenTopRows) * this._options.rowHeight);
        this.render();
    }

    private scrollPage(dir: number): void {
        const deltaRows = dir * this._viewportInfo.numVisibleRows;
        this.scrollTo((this.getRowFromPosition(this._scrollTop) + deltaRows) * this._options.rowHeight);
        this.render();

        if (this._options.enableCellNavigation && this._activeRow != null) {
            let row = this._activeRow + deltaRows;
            const dataLengthIncludingAddNew = this.getDataLengthIncludingAddNew();
            if (row >= dataLengthIncludingAddNew) {
                row = dataLengthIncludingAddNew - 1;
            }
            if (row < 0) {
                row = 0;
            }

            let cell = 0, prevCell = null;
            const prevActivePosX = this._activePosX;
            while (cell <= this._activePosX) {
                if (this.canCellBeActive(row, cell)) {
                    prevCell = cell;
                }
                cell += this.getColspan(row, cell);
            }

            if (prevCell != null) {
                // the cell is not drawn when its column is out of view
                if (!this.getCellNode(row, prevCell))
                    this.scrollCellIntoView(row, prevCell);
                this.setActiveCellInternal(this.getCellNode(row, prevCell));
                this._activePosX = prevActivePosX;
            } else {
                this.resetActiveCell();
            }
        }
    }

    /**
     * Scrolls by one page downward (or paging gap) and updates active cell if navigable.
     */
    navigatePageDown(): void {
        this.scrollPage(1);
    }

    /**
     * Scrolls by one page upward and updates active cell if navigable.
     */
    navigatePageUp(): void {
        this.scrollPage(-1);
    }

    /**
     * Navigates to the first data row.
     */
    navigateTop(): void {
        this.navigateToRow(0);
    }

    /**
     * Navigates to the last data row.
     */
    navigateBottom(): void {
        this.navigateToRow(this.getDataLength() - 1);
    }

    /**
     * Navigates to a specific row, preserving current column when possible.
     * @param row - Target row index.
     * @returns `true` (always reported as handled).
     */
    navigateToRow(row: number): boolean {
        const dataLength = this.getDataLength();
        if (!dataLength) {
            return true;
        }

        if (row < 0)
            row = 0;
        else if (row >= dataLength)
            row = dataLength - 1;

        this.scrollRowIntoView(row, true);

        if (this._options.enableCellNavigation && this._activeRow != null) {
            let cell = 0, prevCell = null;
            const prevActivePosX = this._activePosX;
            while (cell <= this._activePosX) {
                if (this.canCellBeActive(row, cell))
                    prevCell = cell;
                cell += this.getColspan(row, cell);
            }

            if (prevCell != null) {
                // the column that stays active, which may be out of view
                this.scrollCellIntoView(row, prevCell);
                this.setActiveCellInternal(this.getCellNode(row, prevCell));
                this._activePosX = prevActivePosX;
            }
            else
                this.resetActiveCell();
        }
        else
            this.scrollCellIntoView(row, 0);

        return true;
    }

    /**
     * Returns column span for `row`/`cell` via row metadata (`colspan`), or `1`.
     * @param row - View row index.
     * @param cell - Cell index.
     */
    getColspan(row: number, cell: number): number {
        const itemMetadata = (this._data as IDataView).getItemMetadata?.(row) as ItemMetadata;
        if (!itemMetadata || !itemMetadata.columns) {
            return 1;
        }

        const cols = this._cols;
        const columnData = cols[cell] && (itemMetadata.columns[cols[cell].id] || itemMetadata.columns[cell]);
        let colspan = (columnData && columnData.colspan);
        if (colspan === "*") {
            colspan = cols.length - cell;
        } else {
            colspan = colspan || 1;
        }

        return colspan;
    }

    /**
     * Navigates one cell to the right.
     */
    navigateRight(): boolean {
        return this.navigate("right");
    }

    /**
     * Navigates one cell to the left.
     */
    navigateLeft(): boolean {
        return this.navigate("left");
    }

    /**
     * Navigates one row downward.
     */
    navigateDown(): boolean {
        return this.navigate("down");
    }

    /**
     * Navigates one row upward.
     */
    navigateUp(): boolean {
        return this.navigate("up");
    }

    /**
     * Navigates to the next tabbable cell (including next row wrap).
     */
    navigateNext(): boolean {
        return this.navigate("next");
    }

    /**
     * Navigates to the previous tabbable cell (including wrap to prior row).
     */
    navigatePrev(): boolean {
        return this.navigate("prev");
    }

    /**
     * Navigates to the first focusable cell in the active row.
     */
    navigateRowStart(): boolean {
        return this.navigate("home");
    }

    /**
     * Navigates to the last focusable cell in the active row.
     */
    navigateRowEnd(): boolean {
        return this.navigate("end");
    }

    private getColumnCount(): number {
        return this._cols.length;
    }

    private isRTL(): boolean {
        return this._options.rtl;
    }

    private setTabbingDirection(dir: number): void {
        this._tabbingDirection = dir;
    }

    /**
     * Generic navigation dispatcher used by the key handler.
     * @param dir - Direction (`"up"`, `"down"`, `"left"`, `"right"`, `"next"`, `"prev"`, `"home"`, `"end"`).
     */
    navigate(dir: string): boolean {
        if (!this._options.enableCellNavigation) {
            return false;
        }

        // a row cursor only moves between the rows: Left and Right scroll the columns instead, and Tab is not
        // handled, so it leaves the grid
        if (this._options.enableCellNavigation === "row" && dir != "up" && dir != "down") {
            if (dir == "left" || dir == "right") {
                const scrollContainer = this.getScrollContainerX();
                if (!scrollContainer)
                    return false;

                // the arrow keys scroll a page by about this much, and scrollLeft is visual, also right to left
                scrollContainer.scrollLeft += dir == "left" ? -40 : 40;
                return true;
            }

            return false;
        }

        // a list with a row cursor starts it at the first row on Down, or at the last one on Up, when no row has
        // it yet, e.g. right after the grid gets the focus
        if (this._options.enableCellNavigation === "row" && !this._activeCellNode) {
            return this.activateFirstFocusableCell(dir == "down" ? 0 : this.getDataLength() - 1);
        }

        if (!this._activeCellNode && dir != "prev" && dir != "next") {
            return false;
        }

        if (!this.getEditorLock().commitCurrentEdit()) {
            return true;
        }

        this.setFocus();

        if (!this._cellNavigator) {
            const boundThis = bindThis(this);
            this._cellNavigator = new CellNavigator({
                getColumnCount: boundThis.getColumnCount,
                getRowCount: boundThis.getDataLengthIncludingAddNew,
                getColspan: boundThis.getColspan,
                canCellBeActive: boundThis.canCellBeActive,
                setTabbingDirection: boundThis.setTabbingDirection,
                isRTL: boundThis.isRTL
            });
        }

        const pos = this._cellNavigator.navigate(dir, this._activeRow, this._activeCell, this._activePosX);
        if (pos) {
            const { frozenBottomFirst } = this._refs;
            if (frozenBottomFirst != Infinity && pos.row == this.getDataLength()) {
                return;
            }

            const isAddNewRow = (pos.row == this.getDataLength());

            if (!this.isFrozenRow(pos.row)) {
                this.scrollCellIntoView(pos.row, pos.cell, !isAddNewRow);
            }

            this.setActiveCellInternal(this.getCellNode(pos.row, pos.cell))
            this._activePosX = pos.posX;
            return true;
        } else {
            this.setActiveCellInternal(this.getCellNode(this._activeRow, this._activeCell));
            return false;
        }
    }

    /**
     * Makes the first cell of a row that can be active the active cell, scrolling the row into view.
     * @param row - The row.
     * @returns `true` when a cell of the row became active.
     */
    private activateFirstFocusableCell(row: number): boolean {
        if (row < 0 || row >= this.getDataLength())
            return false;

        for (let cell = 0; cell < this.getColumnCount(); cell += this.getColspan(row, cell)) {
            if (this.canCellBeActive(row, cell)) {
                this.scrollCellIntoView(row, cell, true);
                this.setActiveCellInternal(this.getCellNode(row, cell));
                return true;
            }
        }

        return false;
    }

    /**
     * Returns the cell DOM node for `row`/`cell` if rendered (`rowsCache` hit).
     * @param row - View row index.
     * @param cell - Cell index.
     */
    getCellNode(row: number, cell: number): HTMLElement {
        if (this._rowsCache[row]) {
            this.ensureCellNodesInRowsCache(row);
            return this._rowsCache[row].cellNodesByColumnIdx[cell];
        }
        return null;
    }

    /**
     * Activates the cell at `row`/`cell` (no-op if un-navigable or out of bounds).
     * @param row - Target row.
     * @param cell - Target cell.
     */
    setActiveCell(row: number, cell: number): void {
        if (!this._initialized) { return; }
        const cols = this._cols;
        if (row > this.getDataLength() || row < 0 || cell >= cols.length || cell < 0) {
            return;
        }

        if (!this._options.enableCellNavigation) {
            return;
        }

        this.scrollCellIntoView(row, cell, false);
        this.setActiveCellInternal(this.getCellNode(row, cell), false);
    }

    /**
     * Marks a row as active (for row-selection integration) without necessarily changing the active cell DOM.
     * @param row - Row to activate.
     * @param cell - Preferred cell to anchor on.
     * @param suppressScrollIntoView - When `true`, does not scroll the row/cell into view.
     */
    setActiveRow(row: number, cell: number, suppressScrollIntoView?: boolean): void {
        if (!this._initialized)
            return;

        if (row > this.getDataLength() || row < 0 || cell >= this._cols.length || cell < 0)
            return;

        this._activeRow = row;
        if (!suppressScrollIntoView)
            this.scrollCellIntoView(row, cell || 0, false);
    }

    /**
     * Checks whether `row`/`cell` may become the active (focusable) cell.
     * Consults row/column metadata and `focusable` flags.
     * @param row - Row index.
     * @param cell - Cell index.
     * @param tab - When `true`, additionally checks `tabbable`.
     */
    canCellBeActive(row: number, cell: number, tab?: boolean): boolean {
        const cols = this._cols;
        if (!this._options.enableCellNavigation || row >= this.getDataLengthIncludingAddNew() ||
            row < 0 || cell >= cols.length || cell < 0) {
            return false;
        }

        const rowMetadata = (this._data as IDataView).getItemMetadata?.(row);
        if (rowMetadata && typeof rowMetadata.focusable === "boolean") {
            if (!rowMetadata.focusable)
                return false;

            if (tab && typeof rowMetadata.tabbable === "boolean")
                return rowMetadata.tabbable;

            return true;
        }

        const colsMetadata = rowMetadata && rowMetadata.columns;
        if (colsMetadata && cols[cell] && colsMetadata[cols[cell].id] && typeof colsMetadata[cols[cell].id].focusable === "boolean") {
            if (!(colsMetadata[cols[cell].id].focusable))
                return false;
            if (tab && typeof colsMetadata[cols[cell].id].tabbable === "boolean")
                return colsMetadata[cols[cell].id].tabbable;

            return true;
        }

        if (colsMetadata && colsMetadata[cell] && typeof colsMetadata[cell].focusable === "boolean") {
            if (!(colsMetadata[cell].focusable))
                return false;

            if (tab && typeof colsMetadata[cell].tabbable === "boolean")
                return colsMetadata[cell].tabbable;

            return true;
        }

        if (!(cols[cell].focusable))
            return false;

        if (tab && typeof cols[cell].tabbable === "boolean")
            return cols[cell].tabbable;

        return true;
    }

    /**
     * Checks whether `row`/`cell` is selectable (from row/column metadata `selectable`).
     * @param row - Row index.
     * @param cell - Cell index.
     */
    canCellBeSelected(row: number, cell: number): boolean {
        const cols = this._cols;
        if (row >= this.getDataLength() || row < 0 || cell >= cols.length || cell < 0) {
            return false;
        }

        const itemMetadata = (this._data as IDataView).getItemMetadata?.(row);
        if (itemMetadata && typeof itemMetadata.selectable === "boolean") {
            return itemMetadata.selectable;
        }

        const columnMetadata = itemMetadata && itemMetadata.columns && (itemMetadata.columns[cols[cell].id] || itemMetadata.columns[cell]);
        if (columnMetadata && typeof columnMetadata.selectable === "boolean") {
            return columnMetadata.selectable;
        }

        return cols[cell].selectable;
    }

    /**
     * Navigates to `row`/`cell`, optionally forcing edit mode.
     * @param row - Target row.
     * @param cell - Target cell.
     * @param forceEdit - When `true`, forces editor activation.
     */
    gotoCell(row: number, cell: number, forceEdit?: boolean): void {
        if (!this._initialized) { return; }
        if (!this.canCellBeActive(row, cell)) {
            return;
        }

        if (!this.getEditorLock().commitCurrentEdit()) {
            return;
        }

        this.scrollCellIntoView(row, cell, false);

        const newCell = this.getCellNode(row, cell);

        // if selecting the 'add new' row, start editing right away
        this.setActiveCellInternal(newCell, forceEdit || (row === this.getDataLength()) || this._options.autoEdit);

        // if no editor was created, set the focus back on the grid
        if (!this._currentEditor) {
            this.setFocus();
        }
    }

    //////////////////////////////////////////////////////////////////////////////////////////////
    // IEditor implementation for the editor lock

    /**
     * Commits the active editor value (if any), running validation and either
     * executing an {@link EditCommand} via `editCommandHandler` or directly.
     * @param opt.forceValueChange - When `true`, treats unchanged values as changed.
     * @returns `true` when the commit succeeds (or no edit was active).
     */
    commitCurrentEdit(opt?: { forceValueChange?: boolean }): boolean {
        const item = this.getDataItem(this._activeRow);
        const column = this._cols[this._activeCell];
        const self = this;

        if (this._currentEditor) {
            if (this._currentEditor.isValueChanged({ commitEdit: true }) || opt?.forceValueChange) {
                const validationResults = this._currentEditor.validate();

                if (validationResults.valid) {
                    if (this._activeRow < this.getDataLength()) {
                        const editCommand: EditCommand = {
                            row: this._activeRow,
                            cell: self._activeCell,
                            editor: this._currentEditor,
                            serializedValue: this._currentEditor.serializeValue(),
                            prevSerializedValue: this._serializedEditorValue,
                            execute: function () {
                                this.editor.applyValue(item, this.serializedValue);
                                self.updateRow(this.row);
                                self._trigger(self.onCellChange, {
                                    row: this.row,
                                    cell: this.cell,
                                    item: item
                                });
                            },
                            undo: function () {
                                this.editor.applyValue(item, this.prevSerializedValue);
                                self.updateRow(this.row);
                                self._trigger(self.onCellChange, {
                                    row: this.row,
                                    cell: this.cell,
                                    item: item
                                });
                            }
                        };

                        if (this._options.editCommandHandler) {
                            this.makeActiveCellNormal();
                            this._options.editCommandHandler(item, column, editCommand);
                        } else {
                            editCommand.execute();
                            this.makeActiveCellNormal();
                        }

                    } else {
                        const newItem = {} as TItem;
                        this._currentEditor.applyValue(newItem, this._currentEditor.serializeValue());
                        this.makeActiveCellNormal();
                        this._trigger(this.onAddNewRow, { item: newItem, column: column });
                    }

                    // check whether the lock has been re-acquired by event handlers
                    return !this.getEditorLock().isActive();
                } else {
                    // Re-add the CSS class to trigger transitions, if any.
                    this._activeCellNode.classList.remove("invalid");
                    this._activeCellNode.offsetWidth;  // force layout
                    this._activeCellNode.classList.add("invalid");

                    this._trigger(this.onValidationError, {
                        editor: this._currentEditor,
                        cellNode: this._activeCellNode,
                        validationResults: validationResults,
                        row: this._activeRow,
                        cell: this._activeCell,
                        column: column
                    });

                    this._currentEditor.focus();
                    return false;
                }
            }

            this.makeActiveCellNormal();
        }
        return true;
    }

    /**
     * Cancels the active editor (if any) by delegating to `makeActiveCellNormal()`.
     * @returns Always `true`.
     */
    cancelCurrentEdit() {
        this.makeActiveCellNormal();
        return true;
    }

    private rowsToRanges(rows: number[]): CellRange[] {
        const ranges = [];
        const lastCell = this._cols.length - 1;
        for (let i = 0; i < rows.length; i++) {
            ranges.push(new CellRange(rows[i], 0, rows[i], lastCell));
        }
        return ranges;
    }

    /**
     * Returns selected view rows (delegates to the attached selection model).
     * @throws When no selection model is attached.
     */
    getSelectedRows(): number[] {
        if (!this._selectionModel) {
            throw "Selection model is not set";
        }
        return this._selectedRows;
    }

    /**
     * Sets selection from view row indices via the attached selection model.
     * @param rows - Row indices to select.
     * @throws When no selection model is attached.
     */
    setSelectedRows(rows: number[]): void {
        if (!this._selectionModel) {
            throw "Selection model is not set";
        }
        this._selectionModel.setSelectedRanges(this.rowsToRanges(rows));
    }
}

function isPollutingKey(key: string | null | undefined): boolean {
    return key === '__proto__' || key === 'constructor' || key === 'prototype';
}

const contentOnly = {
    contentOnly: true
}

export { SleekGrid as Grid };

