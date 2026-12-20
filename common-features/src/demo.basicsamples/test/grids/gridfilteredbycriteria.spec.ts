import * as corelib from "@serenity-is/corelib";
import { ProductColumns, ProductDialog, ProductRow, ProductService } from "@serenity-is/demo.northwind";
import { mockFetch, mockGridSize, unmockFetch } from "test-utils";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import initPage, { GridFilteredByCriteria } from "../../Modules/Grids/GridFilteredByCriteria/GridFilteredByCriteriaPage";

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

describe("GridFilteredByCriteriaPage", () => {
    it("initializes the grid page", () => {
        const spy = vi.spyOn(corelib, "gridPageInit").mockReturnValue({} as any);
        initPage();
        expect(spy).toHaveBeenCalledWith(GridFilteredByCriteria);
    });
});

describe("GridFilteredByCriteria", () => {
    it("wires up columns, dialog, row and service", () => {
        const grid = new GridFilteredByCriteria({});
        expect(grid["getColumnsKey"]()).toBe(ProductColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(ProductDialog);
        expect(grid["getRowDefinition"]()).toBe(ProductRow);
        expect(grid["getService"]()).toBe(ProductService.baseUrl);
        grid.destroy();
    });

    it("hides some columns at first, to make room for the ones of the criteria", () => {
        const columns = ["ProductID", "ProductName", "Discontinued", "SupplierCompanyName", "CategoryName", "QuantityPerUnit", "UnitsInStock"]
            .map(field => ({ id: field, field }));
        const grid = new GridFilteredByCriteria({});
        vi.spyOn(corelib.EntityGrid.prototype as any, "createColumns").mockReturnValue(columns);
        expect(grid["createColumns"]().filter(x => x.visible !== false).map(x => x.field)).toEqual(
            ["ProductName", "Discontinued", "CategoryName", "UnitsInStock"]);
        grid.destroy();
    });

    it("adds a criteria to the list request", async () => {
        const grid = await new GridFilteredByCriteria({}).initAsync();
        grid["view"].params = {} as any;
        grid["setViewParams"]();
        expect(grid["view"].params.Criteria).toBeTruthy();
        grid.destroy();
    });
});
