import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorLock, type Column } from "../../src/core";
import { SleekGrid } from "../../src/grid";
import { FrozenLayout } from "../../src/layouts/frozen-layout";
import { getMaxSupportedCssHeight } from "../../src/grid/style-utils";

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

/** jsdom has no layout, so the main pane tells the size it would have */
function withSize(grid: SleekGrid, width: number, height: number) {
    const viewport = grid.getScrollContainerX();
    viewport.style.width = width + "px";
    viewport.style.height = height + "px";
    Object.defineProperty(viewport, "clientWidth", { value: width, configurable: true });
    Object.defineProperty(viewport, "clientHeight", { value: height, configurable: true });
    grid.resizeCanvas();
    return grid;
}

const key = (grid: SleekGrid, key: string, ctrlKey = false) =>
    grid.getCanvasNode().dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey, bubbles: true, cancelable: true }));

describe("the highest element of the browser", () => {
    it("is less on a scaled display", () => {
        vi.stubGlobal("devicePixelRatio", 1);
        const height = getMaxSupportedCssHeight();
        vi.stubGlobal("devicePixelRatio", 2);
        expect(getMaxSupportedCssHeight()).toBe(height / 2);
        vi.stubGlobal("devicePixelRatio", 0.5);
        expect(getMaxSupportedCssHeight()).toBe(height);
    });

    it("lets a long list keep its place when the scale changes", () => {
        vi.stubGlobal("devicePixelRatio", 1);
        const grid = withSize(makeGrid({ renderAllRows: false }, { rows: 10, layout: true }), 600, 200);
        const rows = 1_000_000;
        grid.setData({ getLength: () => rows, getItem: (i: number) => ({ c0: i }) } as any);
        grid.scrollRowToTop(600_000);
        const top = () => grid.getViewport().top;
        expect(top()).toBe(600_000);
        vi.stubGlobal("devicePixelRatio", 2);
        grid.resizeCanvas();
        expect(top()).toBe(600_000);
        expect((grid as any)._viewportInfo.realScrollHeight).toBe(getMaxSupportedCssHeight());
    });
});

describe("the row that is active", () => {
    it.each([0, 1, 3])("is brought into view next to %i frozen rows", frozenRows => {
        const grid = withSize(makeGrid({ frozenRows, layoutEngine: new FrozenLayout() }, { rows: 100, layout: true }), 600, 200);
        const rowHeight = grid.getOptions().rowHeight;
        const place = (row: number) => {
            const top = grid.getRowTop(row) - grid.getScrollContainerY().scrollTop;
            return [top, top + rowHeight];
        };
        grid.scrollRowToTop(50);
        expect(place(50)[0]).toBe(0);
        for (const row of [49, 48, 40, 60, 61, 99, 20]) {
            grid.scrollRowIntoView(row);
            expect(place(row)[0]).toBeGreaterThanOrEqual(0);
            expect(place(row)[1]).toBeLessThanOrEqual(200);
        }
    });
});

describe("the column that is active", () => {
    const visible = (grid: SleekGrid) => {
        const { cell } = grid.getActiveCell();
        const left = cell * 60 - Math.abs(grid.getScrollContainerX().scrollLeft);
        return left >= 0 && left + 60 <= 300;
    };

    it.each([false, true])("is brought into view by the keyboard, right to left: %s", rtl => {
        const grid = withSize(makeGrid({ rtl }, { rows: 5, cols: 40, layout: true }), 300, 200);
        grid.setActiveCell(1, 0);
        for (let i = 0; i < 12; i++) {
            key(grid, rtl ? "ArrowLeft" : "ArrowRight");
            expect(grid.getActiveCell()).toEqual({ row: 1, cell: i + 1 });
            expect(visible(grid)).toBe(true);
        }
        expect(Math.sign(grid.getScrollContainerX().scrollLeft)).toBe(rtl ? -1 : 1);
        key(grid, "End");
        expect(grid.getActiveCell()).toEqual({ row: 1, cell: 39 });
        expect(visible(grid)).toBe(true);
        key(grid, "Home");
        expect(grid.getActiveCell()).toEqual({ row: 1, cell: 0 });
        expect(visible(grid)).toBe(true);
    });

    it("stays active and in view with Ctrl+End, Ctrl+Home and Page Down", () => {
        const grid = withSize(makeGrid({}, { rows: 100, cols: 60, layout: true }), 300, 200);
        grid.scrollCellIntoView(0, 50);
        grid.setActiveCell(0, 50);
        for (const [name, ctrl] of [["End", true], ["Home", true], ["PageDown", false]] as [string, boolean][]) {
            grid.getScrollContainerX().scrollLeft = 0;
            (grid as any).handleScroll();
            grid.render();
            key(grid, name, ctrl);
            expect(grid.getActiveCell()?.cell).toBe(50);
            expect(visible(grid)).toBe(true);
        }
    });

    it("goes to the first column when no cell is active", () => {
        const grid = withSize(makeGrid({ enableCellNavigation: false }, { rows: 100, cols: 60, layout: true }), 300, 200);
        grid.scrollCellIntoView(0, 50);
        grid.navigateBottom();
        expect(grid.getScrollContainerX().scrollLeft).toBe(0);
    });

    it("doesn't scroll the others when it is pinned", () => {
        const grid = withSize(makeGrid({ frozenColumns: 1, layoutEngine: new FrozenLayout() }, { rows: 5, cols: 40, layout: true }), 300, 200);
        grid.scrollColumnIntoView(30);
        const before = grid.getScrollContainerX().scrollLeft;
        expect(before).toBeGreaterThan(0);
        grid.scrollColumnIntoView(0);
        expect(grid.getScrollContainerX().scrollLeft).toBe(before);
    });
});
