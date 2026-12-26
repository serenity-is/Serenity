import { addDisposingListener } from "@serenity-is/domwise";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorLock, type Column } from "../../src/core";
import { TextCellEdit } from "../../src/editors/editors";
import { SleekGrid } from "../../src/grid";
import { keepNodeAttribute } from "../../src/grid/internal";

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

describe("texts of cells after they are updated", () => {
    const text = "A & B <x> \"q\"";

    it.each(["updateCell", "updateRow"] as const)("shows a text as it is after %s", method => {
        const grid = makeGrid({ sanitizer: (s: string) => s.replace(/&/g, "&amp;").replace(/<x>/g, "") });
        grid.getDataItem(1).c0 = text;
        grid[method](1, 0);
        expect(grid.getCellNode(1, 0).textContent).toBe(text);
    });

    it("shows the other cells of a row as they are after one is edited", () => {
        const grid = makeGrid({ editable: true }, { column: { editor: TextCellEdit } });
        grid.getDataItem(1).c2 = text;
        grid.invalidate();
        grid.setActiveCell(1, 0);
        grid.editActiveCell();
        grid.getCellNode(1, 0).querySelector("input").value = "R & D";
        grid.getEditorLock().commitCurrentEdit();
        expect(grid.getCellNode(1, 0).textContent).toBe("R & D");
        expect(grid.getCellNode(1, 2).textContent).toBe(text);
    });

    it("sanitizes the text when it is rendered as HTML", () => {
        const sanitizer = vi.fn((s: string) => s.replace(/<i>/g, ""));
        const grid = makeGrid({ enableHtmlRendering: true, sanitizer }, { column: { format: ctx => "<b>" + ctx.value + "</b><i>" } });
        sanitizer.mockClear();
        grid.updateCell(1, 0);
        expect(grid.getCellNode(1, 0).innerHTML).toBe("<b>1:0</b>");
        expect(sanitizer).toHaveBeenCalledTimes(1);
    });
});

describe("tooltips of formatters", () => {
    it("is the title of the cell, also after an update", () => {
        let tooltip = "first";
        const grid = makeGrid({}, { column: { format: ctx => { ctx.tooltip = tooltip; return "x"; } } });
        expect(grid.getCellNode(1, 0).title).toBe("first");
        tooltip = "second";
        grid.updateCell(1, 0);
        expect(grid.getCellNode(1, 0).title).toBe("second");
        tooltip = undefined;
        grid.updateCell(1, 0);
        expect(grid.getCellNode(1, 0).hasAttribute("title")).toBe(false);
        expect(grid.getCellNode(1, 0).hasAttribute("tooltip")).toBe(false);
    });

    it("leaves a title that the formatter sets itself", () => {
        const grid = makeGrid({}, { column: { format: ctx => { ctx.tooltip = "a"; ctx.addAttrs = { title: "b" }; return "x"; } } });
        expect(grid.getCellNode(1, 0).title).toBe("b");
        grid.updateCell(1, 0);
        expect(grid.getCellNode(1, 0).title).toBe("b");
    });
});

describe("cleaning up the elements of cells", () => {
    function withElements(options: any = {}, make?: (row: number) => HTMLElement) {
        let live = 0;
        const grid = makeGrid(options, {
            cols: 1, column: {
                format: ctx => {
                    if (make)
                        return make(ctx.row);
                    live++;
                    return addDisposingListener(document.createElement("b"), () => { live--; });
                }
            }
        });
        return { grid, live: () => live };
    }

    it("is done for rows that are removed", () => {
        const { grid, live } = withElements();
        expect(live()).toBe(10);
        for (let i = 0; i < 5; i++)
            grid.invalidate();
        expect(live()).toBe(10);
        grid.invalidateRow(3);
        expect(live()).toBe(9);
        grid.render();
        grid.destroy();
        expect(live()).toBe(0);
    });

    it("is done for rows and cells that wait for the clean-up of their post renderer", () => {
        vi.useFakeTimers();
        let live = 0;
        const grid = makeGrid({ enableAsyncPostRenderCleanup: true, enableAsyncPostRender: true, asyncPostRenderDelay: -1, asyncPostCleanupDelay: 10 }, {
            cols: 1, column: {
                asyncPostRender: (node: HTMLElement) => {
                    live++;
                    node.append(addDisposingListener(document.createElement("b"), () => { live--; }));
                }
            } as any
        });
        vi.runAllTimers();
        expect(live).toBeGreaterThan(5);
        grid.invalidateAllRows();
        vi.runAllTimers();
        expect(live).toBe(0);
        grid.render();
        vi.runAllTimers();
        grid.invalidateAllRows();
        grid.destroy();
        expect(live).toBe(0);
    });

    it("leaves an element that its formatter keeps", () => {
        const disposed = vi.fn();
        const inner = document.createElement("i");
        inner.setAttribute(keepNodeAttribute, "");
        const kept = document.createElement("b");
        kept.setAttribute(keepNodeAttribute, "");
        kept.append(inner);
        addDisposingListener(kept, disposed);
        const { grid } = withElements({}, row => {
            const wrap = document.createElement("span");
            row === 2 && wrap.append(kept);
            return wrap;
        });
        grid.invalidate();
        grid.updateRow(2);
        grid.invalidateRow(2);
        expect(kept.isConnected).toBe(false);
        grid.render();
        expect(grid.getCellNode(2, 0).contains(kept)).toBe(true);
        expect(inner.parentElement).toBe(kept);
        expect(disposed).not.toHaveBeenCalled();
    });
});

describe("a grid in a cell of another grid", () => {
    function nested(options: any = {}) {
        const outer = makeGrid({ editable: true, ...options }, { column: { editor: TextCellEdit } });
        const inner = makeGrid({ editable: true, autoEdit: true }, { rows: 8, column: { editor: TextCellEdit }, host: outer.getCellNode(2, 1) });
        return { outer, inner };
    }

    it("has the clicks in it, which are in the cell around it for the outer grid", () => {
        const { outer, inner } = nested();
        const clicks: any[] = [];
        outer.onClick.subscribe((_, args) => { clicks.push([args.row, args.cell]); });
        click(inner.getCellNode(5, 2));

        expect(clicks).toEqual([[2, 1]]);
        expect(inner.getActiveCell()).toEqual({ row: 5, cell: 2 });
        expect(outer.getActiveCell()).toBeNull();
        expect(document.activeElement).toBe(inner.getCellNode(5, 2).querySelector("input"));
        expect(outer.getCellFromEvent({ target: inner.getCellNode(5, 2) })).toEqual({ row: 2, cell: 1 });
        expect(inner.getCellFromEvent({ target: inner.getCellNode(5, 2) })).toEqual({ row: 5, cell: 2 });
    });

    it("tells the right cell when a handler of the inner grid draws its rows again", () => {
        const { outer, inner } = nested();
        const clicks: any[] = [];
        inner.onClick.subscribe(() => inner.invalidate());
        outer.onClick.subscribe((_, args) => { clicks.push([args.row, args.cell]); });
        click(inner.getCellNode(5, 2));
        expect(clicks).toEqual([[2, 1]]);
        expect(outer.getActiveCell()).toBeNull();
    });

    it("doesn't open an editor of the outer grid with a double click, or move its active cell with keys", () => {
        const { outer, inner } = nested();
        outer.setActiveCell(0, 0);
        const keys = vi.fn();
        outer.onKeyDown.subscribe(keys);
        inner.getCellNode(5, 2).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
        inner.getCellNode(5, 2).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
        expect(outer.getCellEditor()).toBeFalsy();
        expect(outer.getActiveCell()).toEqual({ row: 0, cell: 0 });
        expect(keys).not.toHaveBeenCalled();
    });
});
