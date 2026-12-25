import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent } from "../../base";
import { RemoteView } from "../../slick";
import { DataGrid } from "../datagrid/datagrid";
import { TreeGridMixin } from "../datagrid/treegridmixin";
import { GridRadioSelectionMixin } from "./gridradioselectionmixin";
import { GridRowSelectionMixin } from "./gridrowselectionmixin";

class ItemGrid extends DataGrid<any, any> {
    filter: (item: any) => boolean;
    protected override getColumns(): any[] {
        return this.options.radio ? [GridRadioSelectionMixin.createSelectColumn(null, { cssClass: "own" }), { id: "Name", field: "Name" }] :
            [GridRowSelectionMixin.createSelectColumn(), { id: "Name", field: "Name" }];
    }
    protected override getSlickOptions() { return { ...super.getSlickOptions(), renderAllRows: true, renderAllCells: true, enableCellNavigation: true }; }
    protected override onViewFilter(item: any) { return this.filter?.(item) ?? true; }
    get selection() { return GridRowSelectionMixin.tryGetInstance(this); }
    get header() { return this.domNode.querySelector<HTMLElement>(".select-all-items"); }
    get boxes() { return Array.from(this.domNode.querySelectorAll<HTMLElement>(".select-item")).map(x => x.classList.contains("checked")); }
    get radios() { return Array.from(this.domNode.querySelectorAll<HTMLInputElement>("input.rad-select-item")); }
}

const items = (...ids: number[]) => ids.map(ID => ({ ID, Name: "n" + ID }));

async function create(options: any = {}) {
    const element = document.body.appendChild(document.createElement("div"));
    return await new ItemGrid({ ...options, element }).initAsync();
}

afterEach(() => {
    Fluent(document.body).empty();
    vi.restoreAllMocks();
});

describe("GridRowSelectionMixin", () => {
    it("selects only the rows that a filter in the browser shows", async () => {
        const grid = await create();
        grid.filter = x => x.ID !== 2;
        grid.setItems(items(1, 2, 3));
        grid.selection.toggleSelectAll();
        expect(grid.selection.getSelectedKeys()).toEqual(["1", "3"]);
        expect(grid.header.classList.contains("checked")).toBe(true);
    });

    it("selects the rows in collapsed groups, and under collapsed rows of a tree that pass the filter", async () => {
        const grouped = await create();
        grouped.setItems([{ ID: 1, g: 1 }, { ID: 2, g: 2 }]);
        grouped.view.setGrouping([{ getter: "g", collapsed: true }]);
        grouped.selection.toggleSelectAll();
        expect(grouped.selection.getSelectedKeys()).toEqual(["1", "2"]);

        const tree = await create();
        tree.filter = x => x.ID !== 3;
        new TreeGridMixin({ grid: tree, getParentId: (x: any) => x.Parent, toggleField: "Name" });
        tree.setItems([{ ID: 1, _collapsed: true }, { ID: 2, Parent: 1 }, { ID: 3, Parent: 1 }]);
        expect(tree.view.getLength()).toBe(1);
        tree.selection.toggleSelectAll();
        expect(tree.selection.getSelectedKeys()).toEqual(["1", "2"]);
    });

    it("draws the rows that are selected by code", async () => {
        const grid = await create();
        grid.setItems(items(1, 2, 3));
        grid.selection.setSelectedKeys(["1", "2"]);
        expect(grid.boxes).toEqual([true, true, false]);
        grid.selection.selectKeys(["3"]);
        expect(grid.boxes).toEqual([true, true, true]);
        expect(grid.header.classList.contains("checked")).toBe(true);
    });

    it("selects and clears the rows of the page that is shown", async () => {
        const grid = await create();
        grid.setItems(items(1, 2));
        grid.selection.toggleSelectAll();
        grid.setItems(items(3, 4));
        expect(grid.header.classList.contains("checked")).toBe(false);
        grid.selection.toggleSelectAll();
        expect(grid.selection.getSelectedKeys()).toEqual(["1", "2", "3", "4"]);
        expect(grid.header.classList.contains("checked")).toBe(true);
        grid.selection.toggleSelectAll();
        expect(grid.selection.getSelectedKeys()).toEqual(["1", "2"]);
    });

    it("unchecks the rows that are gone after a refresh of the same page, but not the ones of another page or filter", async () => {
        const grid = await create();
        const view = grid.view as any as RemoteView;
        view.url = "/list";
        const load = (ids: number[], skip = 0) => view.addData({ Entities: items(...ids), TotalCount: 20, Skip: skip, Take: 10 });
        load([1, 2, 3]);
        grid.selection.toggleSelectAll();
        load([1, 2]);
        expect(grid.selection.getSelectedKeys()).toEqual(["1", "2"]);
        load([11, 12], 10);
        load([1], 0);
        expect(grid.selection.getSelectedKeys()).toEqual(["1", "2"]);
        view.params.ContainsText = "x";
        load([2], 0);
        expect(grid.selection.getSelectedKeys()).toEqual(["1", "2"]);
    });

    it("doesn't change the options that it gets", async () => {
        const grid = await create();
        const options = { selectable: (x: any) => x.ID !== 1 };
        new GridRowSelectionMixin(grid, options);
        new GridRowSelectionMixin(grid, options);
        grid.setItems(items(1, 2));
        grid.selection.toggleSelectAll();
        expect(grid.selection.getSelectedKeys()).toEqual(["2"]);
    });
});

describe("GridRadioSelectionMixin", () => {
    it("has its own radio buttons for each grid, and draws the row that is selected by code", async () => {
        const first = await create({ radio: true }), second = await create({ radio: true });
        const a = new GridRadioSelectionMixin(first), b = new GridRadioSelectionMixin(second);
        first.setItems(items(1, 2));
        second.setItems(items(1, 2));
        a.setSelectedKey("1");
        b.setSelectedKey("2");
        expect(first.radios.map(x => x.checked)).toEqual([true, false]);
        expect(second.radios.map(x => x.checked)).toEqual([false, true]);
        a.clear();
        expect(first.radios.map(x => x.checked)).toEqual([false, false]);
        expect(first.columns[0].cssClass).toBe("own");

        const options = { selectable: () => true };
        const c = new GridRadioSelectionMixin(first, options);
        c.destroy();
        expect(options.selectable).toBeDefined();
        expect(() => c.resetCheckedAndRefresh()).not.toThrow();
    });
});

describe("TreeGridMixin", () => {
    let grid: ItemGrid;

    beforeEach(async () => {
        grid = await create();
        new TreeGridMixin({ grid, getParentId: (x: any) => x.Parent, toggleField: "Name" });
    });

    const load = (entities: any[]) => (grid.view as any).addData({ Entities: entities, TotalCount: entities.length });
    const shown = () => (grid.view as any).getRows().map((x: any) => x.ID);
    const tree = () => [{ ID: 1, Name: "a" }, { ID: 2, Name: "b", Parent: 1 }, { ID: 3, Name: "c" }];

    it("keeps the collapsed rows after a refresh", () => {
        load(tree());
        const root = grid.view.getItemById(1);
        root._collapsed = true;
        grid.view.updateItem(1, root);
        expect(shown()).toEqual([1, 3]);
        load([...tree(), { ID: 4, Name: "d", Parent: 3 }]);
        expect(shown()).toEqual([1, 3, 4]);
    });

    it("shows the rows that are parents of each other, or of themselves", () => {
        load([{ ID: 1, Parent: 2 }, { ID: 2, Parent: 1 }, { ID: 3 }, { ID: 4, Parent: 4 }, { ID: 5, Parent: 4 }]);
        expect(shown()).toEqual([3, 1, 2, 4, 5]);
        const root = grid.view.getItemById(1);
        root._collapsed = true;
        grid.view.updateItem(1, root);
        expect(shown()).toEqual([3, 1, 4, 5]);
    });

    it("opens and closes the active row with the arrow keys", () => {
        load(tree());
        const cell = grid.columns.findIndex(x => x.id === "Name");
        grid.sleekGrid.setActiveCell(0, cell);
        const press = (key: string) => {
            const e: any = { key, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
            grid.sleekGrid.onKeyDown.notify({ row: 0, cell } as any, e);
            return e.preventDefault.mock.calls.length > 0;
        };
        const expanded = () => grid.sleekGrid.getCellNode(0, cell).getAttribute("aria-expanded");
        expect(expanded()).toBe("true");
        expect(press("ArrowRight")).toBe(false);
        expect(press("ArrowLeft")).toBe(true);
        expect(shown()).toEqual([1, 3]);
        expect(expanded()).toBe("false");
        expect(press("ArrowLeft")).toBe(false);
        expect(press("ArrowRight")).toBe(true);
        expect(shown()).toEqual([1, 2, 3]);
    });
});
