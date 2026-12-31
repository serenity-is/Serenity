import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorLock, type Column } from "../../src/core";
import { TextCellEdit } from "../../src/editors/editors";
import { SleekGrid } from "../../src/grid";
import { FrozenLayout } from "../../src/layouts/frozen-layout";
import { RowSelectionModel } from "../../src/plugins/rowselectionmodel";

const grids: SleekGrid[] = [];

afterEach(() => {
    grids.splice(0).reverse().forEach(grid => { try { grid.destroy(); } catch { /* destroyed by the test */ } });
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

function makeGrid(options: any = {}, { rows = 10, cols = 3, column = {} as Partial<Column>, host = document.body, layout = false } = {}) {
    const container = document.createElement("div");
    container.style.height = "200px";
    container.style.width = "600px";
    host.append(container);
    const data = Array.from({ length: rows }, (_, i) => Object.fromEntries(Array.from({ length: cols }, (_, c) => ["c" + c, i + ":" + c])));
    const columns = Array.from({ length: cols }, (_, c) => ({ id: "c" + c, field: "c" + c, name: "C" + c, width: 60, ...column }));
    const grid = new SleekGrid(container, data, columns, {
        renderAllRows: !layout, renderAllCells: !layout, enableCellNavigation: true, editorLock: new EditorLock(), ...options
    });
    grids.push(grid);
    return grid;
}

const click = (el: Element) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

const startHeaders = (grid: SleekGrid) => grid.getContainerNode().querySelectorAll(".slick-header.sg-start .slick-header-column, .sg-start .slick-header-column").length;

describe("resizing while a cell is edited", () => {
    function editCell(options = {}, row = 3) {
        const grid = makeGrid({ editable: true, ...options }, { column: { editor: TextCellEdit } });
        grid.setActiveCell(row, 1);
        grid.editActiveCell();
        const input = grid.getCellNode(row, 1).querySelector("input");
        input.value = "typed";
        return { grid, input };
    }

    it.each([["a row", 3], ["the last row", 9]])("keeps the editor of %s and what is typed", (_, row) => {
        const { grid, input } = editCell({}, row as number);
        grid.getContainerNode().style.width = "500px";
        grid.resizeCanvas();
        expect(input.isConnected).toBe(true);
        expect(grid.getCellNode(row as number, 1).contains(input)).toBe(true);
        expect(grid.getContainerNode().querySelectorAll(".slick-row").length).toBe(10);

        expect(grid.getEditorLock().commitCurrentEdit()).toBe(true);
        expect(grid.getDataItem(row as number).c1).toBe("typed");
        expect(grid.getCellNode(row as number, 1).textContent).toBe("typed");
    });

    it("keeps it also when the columns are fitted to another width", () => {
        const { grid, input } = editCell({ forceFitColumns: true });
        const width = grid.getColumns()[1].width;
        grid.getContainerNode().style.width = "300px";
        grid.resizeCanvas();
        expect(grid.getColumns()[1].width).not.toBe(width);
        expect(input.isConnected).toBe(true);
        expect(grid.getContainerNode().querySelectorAll(".slick-row").length).toBe(10);
        // only a resize keeps it
        grid.invalidate();
        expect(input.isConnected).toBe(false);
        expect(grid.getEditorLock().isActive()).toBe(false);
    });

    it("saves what is typed, and creates the row again, when the pinned columns no longer fit", () => {
        const { grid, input } = editCell({ layoutEngine: new FrozenLayout(), frozenColumns: 2 });
        expect(startHeaders(grid)).toBe(2);
        grid.getContainerNode().style.width = "150px";
        grid.resizeCanvas();
        expect(startHeaders(grid)).toBeLessThan(2);
        expect(input.isConnected).toBe(false);
        expect(grid.getEditorLock().isActive()).toBe(false);
        expect(grid.getDataItem(3).c1).toBe("typed");
        const panes = (row: number) => [0, 1, 2].map(cell => grid.getCellNode(row, cell).closest(".grid-canvas"));
        expect(panes(3)).toEqual(panes(4));
    });

    it("keeps it when only autoHeight changes", () => {
        const { grid, input } = editCell();
        grid.setOptions({ autoHeight: true });
        expect(input.isConnected).toBe(true);
        grid.setOptions({ autoHeight: false });
        expect(input.isConnected).toBe(true);
        expect(input.value).toBe("typed");
        grid.setOptions({ rowHeight: 40 });
        expect(input.isConnected).toBe(false);
    });

    it("moves an editor that is not in the cell, and renders the other cells for their new widths", () => {
        const { grid, input } = editCell({ forceFitColumns: true });
        const editor = grid.getCellEditor() as any;
        editor.position = vi.fn();
        const first = grid.getColumns()[0];
        first.rerenderOnResize = true;
        first.format = ctx => String(ctx.column.width);
        grid.getContainerNode().style.width = "300px";
        grid.resizeCanvas();
        expect(input.isConnected).toBe(true);
        expect(editor.position).toHaveBeenCalled();
        expect(grid.getCellNode(3, 0).textContent).toBe(String(first.width));
        expect(grid.getCellNode(4, 0).textContent).toBe(String(first.width));
    });

    it("ends the edit when the number of rows is not the same", () => {
        const { grid, input } = editCell();
        (grid.getData() as any[]).length = 5;
        grid.resizeCanvas();
        expect(input.isConnected).toBe(false);
        expect(grid.getEditorLock().isActive()).toBe(false);
    });
});

describe("events of changes", () => {
    it("onCellChange tells the row and the cell, also for an undo after the active cell moved", () => {
        let command: any;
        const grid = makeGrid({ editable: true, editCommandHandler: (_: any, __: any, cmd: any) => { command = cmd; cmd.execute(); } }, { column: { editor: TextCellEdit } });
        const changes: any[] = [];
        grid.onCellChange.subscribe((_, args) => { changes.push([args.row, args.cell]); });
        grid.setActiveCell(3, 1);
        grid.editActiveCell();
        grid.getCellNode(3, 1).querySelector("input").value = "changed";
        grid.getEditorLock().commitCurrentEdit();
        grid.setActiveCell(5, 2);
        command.undo();
        expect(changes).toEqual([[3, 1], [3, 1]]);
        expect(grid.getDataItem(3).c1).toBe("3:1");
    });

    it("getSelectedRows gives the rows a handler of onSelectedRowsChanged selects", () => {
        const grid = makeGrid();
        const model = new RowSelectionModel();
        grid.setSelectionModel(model);
        const events: any[] = [];
        grid.onSelectedRowsChanged.subscribe((_, args) => {
            events.push([args.rows, args.changedSelectedRows, args.changedUnselectedRows]);
            args.rows.length > 1 && model.setSelectedRows([0]);
        });
        grid.setSelectedRows([1, 2, 3]);
        expect(model.getSelectedRows()).toEqual([0]);
        expect(grid.getSelectedRows()).toEqual([0]);
        expect(events).toEqual([[[1, 2, 3], [1, 2, 3], []], [[0], [0], [1, 2, 3]]]);
    });

    it("the header and footer cells that are replaced tell their own column", () => {
        const grid = makeGrid({ showHeaderRow: true, showFooterRow: true });
        const gone: string[] = [];
        grid.onBeforeHeaderRowCellDestroy.subscribe((_, args) => { gone.push("h" + args.column.id); });
        grid.onBeforeFooterRowCellDestroy.subscribe((_, args) => { gone.push("f" + args.column.id); });
        grid.setVisibleColumns(["c1", "c2"]);
        expect(gone.sort()).toEqual(["fc0", "fc1", "fc2", "hc0", "hc1", "hc2"]);
    });
});

describe("editors", () => {
    it("of a grid stay open when another grid is destroyed", () => {
        const editorLock = new EditorLock();
        const a = makeGrid({ editable: true, editorLock }, { column: { editor: TextCellEdit } });
        const b = makeGrid({ editable: true, editorLock });
        a.setActiveCell(1, 1);
        a.editActiveCell();
        b.destroy();
        expect(a.getCellEditor()).toBeTruthy();
        expect(editorLock.isActive()).toBe(true);
        a.destroy();
        expect(editorLock.isActive()).toBe(false);
    });

    it("are not created again for a cell that is edited", () => {
        const grid = makeGrid({ editable: true }, { column: { editor: TextCellEdit } });
        grid.setActiveCell(1, 1);
        grid.editActiveCell();
        const editor = grid.getCellEditor();
        const destroy = vi.spyOn(editor, "destroy");
        grid.editActiveCell();
        expect(grid.getCellEditor()).toBe(editor);
        expect(grid.getCellNode(1, 1).querySelectorAll("input").length).toBe(1);

        class Other extends TextCellEdit { }
        grid.editActiveCell(Other);
        expect(grid.getCellEditor()).toBeInstanceOf(Other);
        expect(destroy).toHaveBeenCalledTimes(1);
        expect(grid.getCellNode(1, 1).querySelectorAll("input").length).toBe(1);
    });

    it("keep the keys that choose a word while it is typed", () => {
        const grid = makeGrid({ editable: true }, { column: { editor: TextCellEdit } });
        grid.setActiveCell(1, 1);
        grid.editActiveCell();
        const input = grid.getCellNode(1, 1).querySelector("input");
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true }));
        expect(grid.getCellEditor()).toBeTruthy();
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(grid.getCellEditor()).toBeFalsy();
    });
});

describe("destroying a grid", () => {
    it("stops the work that waits", () => {
        vi.useFakeTimers();
        const frames: (() => void)[] = [];
        vi.stubGlobal("requestAnimationFrame", (fn: () => void) => frames.push(fn));
        const grid = makeGrid({ enableAsyncPostRender: true, asyncPostRenderDelay: 10 }, { column: { asyncPostRender: () => { } } });
        grid.getScrollContainerY().dispatchEvent(new Event("scroll"));
        expect(frames.length).toBeGreaterThan(0);
        grid.destroy();
        expect(() => { frames.forEach(fn => fn()); vi.runAllTimers(); }).not.toThrow();
    });
});

describe("options that are set later", () => {
    it("frozenColumns pins the columns, and leaves the object of the caller", () => {
        const grid = makeGrid({ layoutEngine: new FrozenLayout() });
        const options = { frozenColumns: 2 };
        grid.setOptions(options);
        expect(options).toEqual({ frozenColumns: 2 });
        expect(grid.getLayoutInfo().pinnedStartCols).toBe(2);
        expect(startHeaders(grid)).toBe(2);
        grid.setOptions({ frozenColumns: 0 });
        expect(grid.getLayoutInfo().pinnedStartCols).toBe(0);
        expect(grid.getColumns().map(x => x.id)).toEqual(["c0", "c1", "c2"]);
    });

    it("enableAddRow gives room for the new row, which has its class", () => {
        const grid = makeGrid({ enableAddRow: false }, { rows: 50 });
        const height = () => (grid as any)._viewportInfo.virtualHeight / grid.getOptions().rowHeight;
        const before = height();
        grid.setOptions({ enableAddRow: true });
        expect(height()).toBe(before + 1);
        expect(grid.getCellNode(50, 0).parentElement.classList.contains("new-row")).toBe(true);
        grid.setOptions({ enableAddRow: false });
        expect(height()).toBe(before);
        expect(grid.getCellNode(50, 0)).toBeFalsy();
    });

    it("enableTabKeyNavigation is for both directions of the Tab key", () => {
        const grid = makeGrid({ enableTabKeyNavigation: false });
        grid.setActiveCell(1, 1);
        for (const shiftKey of [false, true]) {
            const e = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
            grid.getCellNode(1, 1).dispatchEvent(e);
            expect(e.defaultPrevented).toBe(false);
        }
        expect(grid.getActiveCell()).toEqual({ row: 1, cell: 1 });
        grid.setOptions({ enableTabKeyNavigation: true });
        grid.getCellNode(1, 1).dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
        expect(grid.getActiveCell()).toEqual({ row: 1, cell: 0 });
    });
});

describe("pinned columns", () => {
    const pinned = () => Array.from({ length: 4 }, (_, i) => ({ id: "p" + i, field: "c0", name: "P" + i, width: 100, frozen: i === 0 }));

    it("are right when the grid gets its size right after its columns", () => {
        const grid = makeGrid({ layoutEngine: new FrozenLayout() });
        const container = grid.getContainerNode();
        container.style.width = "150px";
        grid.resizeCanvas();
        grid.setColumns(pinned());
        expect(startHeaders(grid)).toBe(0);
        container.style.width = "800px";
        grid.resizeCanvas();
        expect(grid.getLayoutInfo().pinnedStartCols).toBe(1);
        expect(startHeaders(grid)).toBe(1);
        expect(grid.getCellNode(1, 0).closest(".sg-start")).toBeTruthy();
    });

    it("are right when the size changed before the columns are set", () => {
        const grid = makeGrid({ layoutEngine: new FrozenLayout() });
        grid.getContainerNode().style.width = "150px";
        const created = vi.fn();
        grid.onHeaderCellRendered.subscribe(created);
        grid.setColumns(pinned());
        expect(grid.getLayoutInfo().pinnedStartCols).toBe(0);
        expect(startHeaders(grid)).toBe(0);
        // once for the size of before, and once for the one that is measured
        expect(created).toHaveBeenCalledTimes(8);
    });

    it("don't need the headers more than once", () => {
        const grid = makeGrid({ layoutEngine: new FrozenLayout() });
        const created = vi.fn();
        grid.onHeaderCellRendered.subscribe(created);
        grid.setColumns(pinned());
        expect(startHeaders(grid)).toBe(1);
        expect(created).toHaveBeenCalledTimes(4);
    });

    it("have the box of a cell in their own canvas", () => {
        const grid = makeGrid({ layoutEngine: new FrozenLayout() });
        grid.setColumns(pinned().map((x, i) => ({ ...x, frozen: i < 2, width: 50 + i * 10 })));
        expect([0, 1, 2, 3].map(i => grid.getCellNodeBox(1, i).left)).toEqual([0, 50, 0, 70]);
        expect(grid.getCellNodeBox(1, 3).right).toBe(150);
    });
});

describe("widths of headers", () => {
    it("are set without measuring them", () => {
        const grid = makeGrid();
        const measured = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get");
        grid.getColumns()[1].width = 90;
        (grid as any).applyColumnHeaderWidths();
        expect(measured.mock.contexts.filter((x: any) => x.classList.contains("slick-header-column"))).toEqual([]);
        expect(parseInt(grid.getHeaderColumn(1).style.width, 10)).toBeGreaterThan(parseInt(grid.getHeaderColumn(0).style.width, 10));
        measured.mockRestore();
    });
});

describe("dragging a column", () => {
    it("scrolls to the side the column is dragged to, until it is dropped", () => {
        vi.useFakeTimers();
        let sortable: any;
        vi.stubGlobal("Sortable", { create: (_: any, options: any) => { sortable = options; return { destroy() { }, toArray: (): string[] => [] }; } });
        const grid = makeGrid({ enableColumnReorder: true }, { cols: 20 });
        const viewport = grid.getScrollContainerX();
        Object.defineProperty(viewport, "clientWidth", { value: 600 });
        viewport.scrollLeft = 500;
        const over = (pageX: number) => {
            const e = new MouseEvent("dragover", { bubbles: true });
            Object.defineProperty(e, "pageX", { value: pageX });
            document.body.dispatchEvent(e);
            vi.advanceTimersByTime(200);
            return viewport.scrollLeft;
        };
        const item = grid.getHeaderColumn(5);
        sortable.onStart({ item, originalEvent: { pageX: 300 } });
        expect(over(300)).toBe(500);
        expect(over(595)).toBe(520);
        expect(over(5)).toBe(500);
        sortable.onEnd({ item, stopPropagation() { } });
        expect(over(595)).toBe(500);
        delete (globalThis as any).Sortable;
    });
});
