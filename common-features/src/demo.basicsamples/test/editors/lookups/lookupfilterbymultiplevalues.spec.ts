import * as corelib from "@serenity-is/corelib";
import { CategoryRow, ProductColumns, ProductDialog, ProductRow, ProductService } from "@serenity-is/demo.northwind";
import { mockAdmin, mockFetch, mockGridSize, mockRowLookup, unmockFetch } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, {
    LookupFilterByMultipleDialog,
    LookupFilterByMultipleGrid,
    ProduceSeafoodCategoryEditor
} from "../../../Modules/Editors/Lookups/LookupFilterByMultipleValues/LookupFilterByMultipleValuesPage";
import { LookupFilterByMultipleForm } from "../../../Modules/ServerTypes/Demo";
import { mockSampleGrid } from "../../mock-sample-grid";

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    mockRowLookup(CategoryRow, [
        { CategoryID: 1, CategoryName: "Beverages" },
        { CategoryID: 2, CategoryName: "Produce" },
        { CategoryID: 3, CategoryName: "Seafood" },
        { CategoryID: 4, CategoryName: "Condiments" }
    ]);
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("LookupFilterByMultipleValuesPage", () => {
    it("initializes the grid page and opens the first record", () => {
        const grid = mockSampleGrid();
        const init = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        initPage();
        expect(init).toHaveBeenCalledWith(LookupFilterByMultipleGrid);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.editItem).toHaveBeenCalledWith(1);
    });
});

describe("LookupFilterByMultipleGrid", () => {
    it("wires up columns, dialog, row and service", () => {
        const grid = new LookupFilterByMultipleGrid({});
        expect(grid["getColumnsKey"]()).toBe(ProductColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(LookupFilterByMultipleDialog);
        expect(grid["getRowDefinition"]()).toBe(ProductRow);
        expect(grid["getService"]()).toBe(ProductService.baseUrl);
        grid.destroy();
    });

    it("filters products by produce and seafood criteria", async () => {
        const grid = await new LookupFilterByMultipleGrid({}).initAsync();
        grid["view"].params = {} as any;
        grid["setViewParams"]();
        expect(grid["view"].params.Criteria).toBeTruthy();
        grid.destroy();
    });
});

describe("LookupFilterByMultipleDialog", () => {
    it("extends the product dialog and uses the custom form", () => {
        const dialog = new LookupFilterByMultipleDialog({});
        expect(dialog instanceof ProductDialog).toBe(true);
        expect(dialog["getFormKey"]()).toBe(LookupFilterByMultipleForm.formKey);
        dialog.destroy();
    });
});

describe("ProduceSeafoodCategoryEditor", () => {
    it("uses the category lookup key", () => {
        const editor = new ProduceSeafoodCategoryEditor({});
        expect(editor["getLookupKey"]()).toBe(CategoryRow.lookupKey);
        editor.destroy();
    });

    it("filters items to produce and seafood", () => {
        const editor = new ProduceSeafoodCategoryEditor({});
        const lookup = CategoryRow.getLookup();
        const items = editor["getItems"](lookup);
        expect(items.length).toBe(2);
        expect(items.map((x: any) => x.CategoryName).sort()).toEqual(["Produce", "Seafood"]);
        editor.destroy();
    });
});
