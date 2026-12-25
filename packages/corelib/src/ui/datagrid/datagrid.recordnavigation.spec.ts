import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockFetch } from "../../test/mocks";
import { isRecordNavigationSource } from "../helpers/recordnavigationsource";
import { EntityGrid } from "./entitygrid";

beforeEach(() => {
    mockFetch({ "*": () => ({}) });
});

class TestGrid extends EntityGrid<any, any> {
    protected override getIdProperty() { return "ID"; }
    public callInitDialog(dialog: any) { this.initDialog(dialog); }
}

class NoNavigationGrid extends TestGrid {
    protected override getRecordNavigationSource(): null { return null; }
}

async function createGrid(ids: number[], paging?: { page: number, rowsPerPage: number, totalCount: number }, type = TestGrid) {
    const grid = await new type({}).initAsync();
    grid.view.setItems(ids.map(ID => ({ ID })), true);
    const info = grid.view.getPagingInfo.bind(grid.view);
    vi.spyOn(grid.view, "getPagingInfo").mockImplementation(() => ({ ...info(), rowsPerPage: 0, actualRowsPerPage: 0, page: 1, ...paging,
        ...(paging ? { actualRowsPerPage: paging.rowsPerPage } : null) }));
    return grid;
}

describe("DataGrid as a record navigation source", () => {
    it("is one", async () => {
        const grid = await createGrid([1, 2, 3]);
        expect(isRecordNavigationSource(grid)).toBe(true);
    });

    it("tells where a record is among its rows", async () => {
        const grid = await createGrid([5, 6, 7]);
        expect(grid.getRecordPosition(5)).toEqual({ index: 0, total: 3, hasPrevious: false, hasNext: true });
        expect(grid.getRecordPosition("6")).toEqual({ index: 1, total: 3, hasPrevious: true, hasNext: true });
        expect(grid.getRecordPosition(7)).toEqual({ index: 2, total: 3, hasPrevious: true, hasNext: false });
        expect(grid.getRecordPosition(8)).toBeNull();
        expect(grid.getRecordPosition(null)).toBeNull();
    });

    it("counts the records of the pages before, and knows there are more after", async () => {
        const grid = await createGrid([21, 22, 23], { page: 3, rowsPerPage: 3, totalCount: 10 });
        expect(grid.getRecordPosition(21)).toEqual({ index: 6, total: 10, hasPrevious: true, hasNext: true });
        expect(grid.getRecordPosition(23)).toEqual({ index: 8, total: 10, hasPrevious: true, hasNext: true });
    });

    it("returns the record before or after one in its rows", async () => {
        const grid = await createGrid([5, 6, 7]);
        expect(grid.getAdjacentRecordId(6, 1)).toBe(7);
        expect(grid.getAdjacentRecordId(6, -1)).toBe(5);
        expect(grid.getAdjacentRecordId(7, 1)).toBeNull();
        expect(grid.getAdjacentRecordId(5, -1)).toBeNull();
        expect(grid.getAdjacentRecordId(9, 1)).toBeNull();
    });

    it("steps from the last index of a record that is not in its rows any more", async () => {
        const grid = await createGrid([5, 7]);
        // 6 was at index 1, and 7 has taken its place
        expect(grid.getAdjacentRecordId(6, 1, 1)).toBe(7);
        expect(grid.getAdjacentRecordId(6, -1, 1)).toBe(5);
    });

    it("loads the next page for the record after the last one of a page", async () => {
        const grid = await createGrid([1, 2], { page: 1, rowsPerPage: 2, totalCount: 4 });
        const setPaging = vi.spyOn(grid.view, "setPagingOptions").mockImplementation(() => {
            vi.spyOn(grid.view, "getPagingInfo").mockReturnValue({ page: 2 } as any);
            grid.view.setItems([{ ID: 3 }, { ID: 4 }], true);
        });
        const result = grid.getAdjacentRecordId(2, 1);
        expect(setPaging).toHaveBeenCalledWith({ page: 2 });
        expect(await result).toBe(3);
    });

    it("loads the previous page for the record before the first one of a page", async () => {
        const grid = await createGrid([3, 4], { page: 2, rowsPerPage: 2, totalCount: 4 });
        const setPaging = vi.spyOn(grid.view, "setPagingOptions").mockImplementation(() => {
            vi.spyOn(grid.view, "getPagingInfo").mockReturnValue({ page: 1 } as any);
            grid.view.setItems([{ ID: 1 }, { ID: 2 }], true);
        });
        const result = grid.getAdjacentRecordId(3, -1);
        expect(setPaging).toHaveBeenCalledWith({ page: 1 });
        expect(await result).toBe(2);
    });

    it("sets itself as the navigation source of the dialogs it opens, unless they have one", async () => {
        const grid = await createGrid([1, 2]);
        const dialog = { navigationSource: null as any, element: { on: vi.fn() }, domNode: document.createElement("div") };
        grid.callInitDialog(dialog);
        expect(dialog.navigationSource).toBe(grid);

        const other = {};
        const second = { navigationSource: other, element: { on: vi.fn() }, domNode: document.createElement("div") };
        grid.callInitDialog(second);
        expect(second.navigationSource).toBe(other);
    });

    it("does not when its getRecordNavigationSource returns null", async () => {
        const grid = await createGrid([1, 2], null, NoNavigationGrid);
        const dialog = { navigationSource: null as any, element: { on: vi.fn() }, domNode: document.createElement("div") };
        grid.callInitDialog(dialog);
        expect(dialog.navigationSource).toBeNull();
    });

    it("tells when its records are loaded again", async () => {
        const grid = await createGrid([1, 2]);
        const handler = vi.fn();
        const stop = grid.subscribeRecordsChanged(handler);
        grid.view.onDataLoaded.notify({ dataView: grid.view });
        expect(handler).toHaveBeenCalledTimes(1);
        stop();
        grid.view.onDataLoaded.notify({ dataView: grid.view });
        expect(handler).toHaveBeenCalledTimes(1);
    });
});
