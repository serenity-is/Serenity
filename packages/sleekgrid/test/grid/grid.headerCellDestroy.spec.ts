import { describe, expect, it } from "vitest";
import { SleekGrid } from "../../src/grid/sleekgrid";

function createGrid() {
    const container = document.body.appendChild(document.createElement("div"));
    return new SleekGrid(container, [], [
        { id: "a", name: "A", field: "a" },
        { id: "b", name: "B", field: "b" },
        { id: "c", name: "C", field: "c" }
    ], {});
}

describe("onBeforeHeaderCellDestroy when the columns are shown or hidden", () => {
    it("is raised for the header cell of a column that was hidden, with that column", () => {
        const grid = createGrid();
        const destroyed: [string, string][] = [];
        grid.onBeforeHeaderCellDestroy.subscribe((_, args) => { destroyed.push([args.column.id, args.node.dataset.id]); });

        grid.getAllColumns()[0].visible = false;
        grid.invalidateColumns();

        // each cell with its own column, though the indexes of b and c changed
        expect(destroyed).toEqual([["a", "a"], ["b", "b"], ["c", "c"]]);
        grid.destroy();
    });

    it("is raised when the last visible columns are hidden", () => {
        const grid = createGrid();
        const destroyed: string[] = [];
        const rendered: string[] = [];
        grid.onBeforeHeaderCellDestroy.subscribe((_, args) => { destroyed.push(args.column.id); });
        grid.onHeaderCellRendered.subscribe((_, args) => { rendered.push(args.column.id); });

        grid.getAllColumns().forEach(x => x.visible = false);
        grid.invalidateColumns();

        expect(destroyed).toEqual(["a", "b", "c"]);
        expect(rendered).toEqual([]);
        expect(grid.getColumns()).toEqual([]);
        grid.destroy();
    });
});
