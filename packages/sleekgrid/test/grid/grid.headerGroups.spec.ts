import { afterEach, describe, expect, it, vi } from "vitest";
import type { Column } from "../../src/core/column";
import { SleekGrid } from "../../src/grid/sleekgrid";
import { TreeColumns, type TreeColumn } from "../../src/grid/tree-columns";
import { FrozenLayout } from "../../src/layouts/frozen-layout";

const tree = (): TreeColumn[] => [
    { id: "name", name: "Name", width: 100 },
    {
        id: "2026", name: "2026", toolTip: "The year", headerCssClass: "year", columns: [
            { id: "h1", name: "First half", columns: [{ id: "q1", width: 50 }, { id: "q2", width: 60 }] },
            { id: "h2", name: "Second half", columns: [{ id: "q3", width: 70 }, { id: "q4", width: 80 }] }
        ]
    },
    { id: "total", name: "Total", width: 90 }
];

const flat = () => new TreeColumns(tree()).extractColumns();

function create(columns: Column[] = flat(), options: any = {}) {
    const container = document.body.appendChild(document.createElement("div"));
    return new SleekGrid(container, [], columns, { enableColumnReorder: false, ...options });
}

/** The cells of the header rows of the groups, as `name:width`, with a dash for a column without a group. */
const rows = (grid: SleekGrid, band = "main") => Array.from(grid.getContainerNode().querySelectorAll(`.slick-header-groups.sg-${band} .slick-header-group-row`))
    .map(row => Array.from(row.children).map((x: HTMLElement) => `${x.textContent || "-"}:${parseInt(x.style.width, 10)}`));

const groupsOf = (grid: SleekGrid) => grid.getContainerNode().querySelector<HTMLElement>(".slick-header-groups.sg-main");

afterEach(() => { document.body.innerHTML = ""; });

describe("column groups", () => {
    it("has no header row for the groups when no column has one", () => {
        const grid = create([{ id: "a" }, { id: "b" }]);
        expect(groupsOf(grid).hidden).toBe(true);
        expect(rows(grid)).toEqual([]);
    });

    it("has a row for each level, with a cell over the columns of each group", () => {
        const grid = create();
        expect(groupsOf(grid).hidden).toBe(false);
        expect(rows(grid)).toEqual([
            ["-:100", "2026:260", "-:90"],
            ["-:100", "First half:110", "Second half:150", "-:90"]
        ]);
        const year = groupsOf(grid).querySelector<HTMLElement>(".year");
        expect(year.title).toBe("The year");
        // the headers of the columns are as before
        expect(grid.getHeader().children).toHaveLength(6);
    });

    it("has an empty cell over the adjacent columns without a group, under the same one", () => {
        const group = { name: "G" }, inner = { name: "I" };
        expect(rows(create([{ id: "a", width: 40 }, { id: "b", width: 50 }, { id: "c", width: 60, headerGroups: [group] },
            { id: "d", width: 70, headerGroups: [group] }, { id: "e", width: 80, headerGroups: [group, inner] }, { id: "f", width: 90 }])))
            .toEqual([["-:90", "G:210", "-:90"], ["-:90", "-:130", "I:80", "-:90"]]);
    });

    it("marks the header of the last column of each group, for the line after it", () => {
        const ends = (grid: SleekGrid) => Array.from(grid.getContainerNode().querySelectorAll<HTMLElement>(".slick-header-group-end")).map(x => x.dataset.id);
        const grid = create();
        expect(ends(grid)).toEqual(["name", "q2", "q4", "total"]);
        grid.setColumns(grid.getColumns().filter(x => x.id !== "q2"));
        expect(ends(grid)).toEqual(["name", "q1", "q4", "total"]);
        expect(ends(create([{ id: "a" }, { id: "b" }]))).toEqual([]);
    });

    it("matches the groups by their ids, or else by their names", () => {
        const column = (id: string, group: any): Column => ({ id, width: 40, headerGroups: [group] });
        expect(rows(create([column("a", { name: "X" }), column("b", { name: "X" }), column("c", { id: "x", name: "X" }), column("d", { id: "x", name: "X" })])))
            .toEqual([["X:80", "X:80"]]);
    });

    it("doesn't join the same name under different parents", () => {
        const columns = new TreeColumns([2025, 2026].map(year => ({ id: String(year), name: String(year), columns: [{ name: "Q1", columns: [{ id: "m" + year, width: 40 }] }] }))).extractColumns();
        expect(rows(create(columns))).toEqual([["2025:40", "2026:40"], ["Q1:40", "Q1:40"]]);
    });

    it("follows the columns when one is hidden, moved away from its group, or resized", () => {
        const grid = create();
        const columns = grid.getColumns();
        grid.setColumns(columns.filter(x => x.id !== "q1"));
        expect(rows(grid)[1]).toEqual(["-:100", "First half:60", "Second half:150", "-:90"]);

        const [name, q1, q2, q3, q4, total] = columns;
        grid.setColumns([q1, name, q2, q3, q4, total]);
        expect(rows(grid)[0]).toEqual(["2026:50", "-:100", "2026:210", "-:90"]);

        q4.width = 180;
        grid.columnsResized();
        expect(rows(grid)[0]).toEqual(["2026:50", "-:100", "2026:310", "-:90"]);

        grid.setColumns([name, total]);
        expect(groupsOf(grid).hidden).toBe(true);
    });

    it("splits a group between the pinned columns and the others", () => {
        // a container in a test has no width, so the grid would find no room to pin the columns
        const limit = vi.spyOn(SleekGrid.prototype as any, "adjustPinnedColsLimit").mockImplementation(function (this: any) { this._refs.config.pinnedLimit = 2; });
        const columns = flat();
        columns[0].frozen = columns[1].frozen = true;
        const grid = create(columns, { layoutEngine: new FrozenLayout() });
        limit.mockRestore();
        expect(rows(grid, "start")).toEqual([["-:100", "2026:50"], ["-:100", "First half:50"]]);
        expect(rows(grid)).toEqual([["2026:210", "-:90"], ["First half:60", "Second half:150", "-:90"]]);
    });

    it("tells when the header of a group is created, with the columns under it", () => {
        const grid = create(flat(), { explicitInitialization: true });
        const rendered = vi.fn();
        grid.onHeaderGroupRendered.subscribe((_, args) => rendered(args.group.name, args.level, args.columns.map(x => x.id).join(), args.node.textContent));
        grid.init();
        expect(rendered.mock.calls).toEqual([
            ["2026", 0, "q1,q2,q3,q4", "2026"],
            ["First half", 1, "q1,q2", "First half"],
            ["Second half", 1, "q3,q4", "Second half"]
        ]);
    });
});
