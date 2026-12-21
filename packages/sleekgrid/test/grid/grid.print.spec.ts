import { afterEach, describe, expect, it } from "vitest";
import type { Column } from "../../src/core";
import { SleekGrid } from "../../src/grid";

interface PrintRow {
    id: number;
    name: string;
}

const columns: Column<PrintRow>[] = [{ id: "id", field: "id", name: "Id" }, { id: "name", field: "name", name: "Name" }];
const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i, name: "Row " + i }));

const grids: SleekGrid<PrintRow>[] = [];

function createGrid(data: any, options: Record<string, unknown> = {}) {
    const container = document.createElement("div");
    container.style.height = "200px";
    document.body.append(container);
    const grid = new SleekGrid(container, data, columns.map(c => ({ ...c })), options);
    grids.push(grid);
    return { container, grid };
}

// the rows of the main pane, as the pinned columns have their own
const rowCount = (container: HTMLElement) => Math.max(0, ...[...container.querySelectorAll(".grid-canvas")].map(x => x.querySelectorAll(":scope > .slick-row").length));
const print = () => window.dispatchEvent(new Event("beforeprint"));
const printed = () => window.dispatchEvent(new Event("afterprint"));

describe("SleekGrid printing", () => {
    afterEach(() => {
        printed();
        while (grids.length)
            grids.pop()?.destroy();
        document.body.innerHTML = "";
    });

    it("draws all its rows while the page is printed, and only the ones it shows after", () => {
        const { container, grid } = createGrid(rows(200));
        const shown = rowCount(container);
        expect(shown).toBeLessThan(200);

        print();
        expect(container.classList.contains("sg-printing")).toBe(true);
        expect(rowCount(container)).toBe(200);
        expect(grid.getOptions().renderAllRows).toBe(true);

        printed();
        expect(container.classList.contains("sg-printing")).toBe(false);
        expect(grid.getOptions().renderAllRows).toBeFalsy();
        expect(rowCount(container)).toBe(shown);
    });

    it("prints the rows it shows when it has more than the limit", () => {
        const { container } = createGrid(rows(50), { printRowLimit: 20 });
        const shown = rowCount(container);
        print();
        expect(container.classList.contains("sg-printing")).toBe(false);
        expect(rowCount(container)).toBe(shown);
    });

    it("prints the rows it shows when the limit is zero", () => {
        const { container } = createGrid(rows(50), { printRowLimit: 0 });
        print();
        expect(container.classList.contains("sg-printing")).toBe(false);
    });

    it("prints the rows it shows when some rows are not loaded, e.g. of a virtual scroll view", () => {
        const data = rows(50);
        const view = { getLength: () => data.length, getItem: (i: number) => i < 10 ? data[i] : undefined, getItemMetadata: (): any => null };
        const { container } = createGrid(view);
        print();
        expect(container.classList.contains("sg-printing")).toBe(false);
    });

    it("keeps the render options that it had", () => {
        const { container, grid } = createGrid(rows(30), { renderAllCells: true });
        print();
        printed();
        expect(grid.getOptions().renderAllCells).toBe(true);
        expect(grid.getOptions().renderAllRows).toBeFalsy();
        expect(container.classList.contains("sg-printing")).toBe(false);
    });

    it("stops listening when it is destroyed", () => {
        const { container, grid } = createGrid(rows(30));
        grids.pop();
        grid.destroy();
        print();
        expect(container.classList.contains("sg-printing")).toBe(false);
    });
});
