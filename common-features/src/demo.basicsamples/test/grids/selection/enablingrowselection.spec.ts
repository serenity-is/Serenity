import * as corelib from "@serenity-is/corelib";
import { SupplierDialog, SupplierRow, SupplierService } from "@serenity-is/demo.northwind";
import { mockFetch, mockGridSize, unmockFetch } from "test-utils";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import initPage, { RowSelectionGrid } from "../../../Modules/Grids/Selection/EnablingRowSelection/EnablingRowSelectionPage";
import { RowSelectionSampleColumns } from "../../../Modules/ServerTypes/Demo";

beforeAll(() => {
    mockGridSize();
});

beforeEach(() => {
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterEach(() => {
    unmockFetch();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("EnablingRowSelectionPage", () => {
    it("initializes the grid page", () => {
        const spy = vi.spyOn(corelib, "gridPageInit").mockReturnValue({} as any);
        initPage();
        expect(spy).toHaveBeenCalledWith(RowSelectionGrid);
    });
});

describe("RowSelectionGrid", () => {
    it("wires up columns, dialog, row and service", () => {
        const grid = new RowSelectionGrid({});
        expect(grid["getColumnsKey"]()).toBe(RowSelectionSampleColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(SupplierDialog);
        expect(grid["getRowDefinition"]()).toBe(SupplierRow);
        expect(grid["getService"]()).toBe(SupplierService.baseUrl);
        grid.destroy();
    });

    it("selects the first row when the rows are loaded, and leaves the selection alone after that", async () => {
        const grid = await new RowSelectionGrid({}).initAsync();
        expect(grid.sleekGrid.getSelectedRows()).toEqual([]);
        grid.view.setItems([{ SupplierID: 18 }, { SupplierID: 16 }], true);
        grid.view.onDataLoaded.notify({} as any);
        expect(grid.sleekGrid.getSelectedRows()).toEqual([0]);

        grid.sleekGrid.setSelectedRows([1]);
        grid.view.onDataLoaded.notify({} as any);
        expect(grid.sleekGrid.getSelectedRows()).toEqual([1]);
        grid.destroy();
    });
});
