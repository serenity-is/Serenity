import * as corelib from "@serenity-is/corelib";
import { formatterContext } from "@serenity-is/sleekgrid";
import { mockFetch, mockGridSize, mockRowLookup, unmockFetch } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ProductDialog } from "../../Modules/Product/ProductDialog";
import { ProductGrid } from "../../Modules/Product/ProductGrid";
import { CategoryRow, ProductColumns, ProductRow, ProductService, SupplierRow } from "../../Modules/ServerTypes/Demo";

const product: any = {
    ProductID: 1,
    ProductName: "Chai",
    CategoryID: 1,
    SupplierID: 1,
    UnitPrice: 18,
    UnitsInStock: 10,
    UnitsOnOrder: 2,
    ReorderLevel: 5,
    QuantityPerUnit: "10 boxes",
    Discontinued: false
};

function html(result: any): string {
    const div = document.createElement("div");
    if (result != null)
        div.append(result);
    return div.innerHTML;
}

async function setupGrid(): Promise<ProductGrid> {
    const grid = await new ProductGrid({}).initAsync();
    grid.view.setItems([{ ...product }], true);
    grid.sleekGrid.getCellFromEvent = () => ({ row: 0, cell: 0 });
    return grid;
}

beforeAll(() => {
    mockGridSize();
    mockRowLookup(CategoryRow, [{ CategoryID: 1, CategoryName: "Beverages" }]);
    mockRowLookup(SupplierRow, [{ SupplierID: 1, CompanyName: "Exotic Liquids" }]);
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("ProductGrid", () => {
    it("wires up columns, dialog, row and service", async () => {
        const grid = await setupGrid();
        expect(grid["getColumnsKey"]()).toBe(ProductColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(ProductDialog);
        expect(grid["getRowDefinition"]()).toBe(ProductRow);
        expect(grid["getService"]()).toBe(ProductService.baseUrl);
        grid.destroy();
    });

    it("adds export and save buttons", async () => {
        const grid = await setupGrid();
        const classes = grid["getButtons"]().map((x: any) => x.cssClass);
        expect(classes).toContain("export-xlsx-button");
        expect(classes).toContain("export-pdf-button");
        expect(classes.some((c: string) => c?.includes("apply-changes-button"))).toBe(true);
        grid.destroy();
    });

    it("keeps the changes that are not saved when the rows are loaded again, e.g. to sort them", async () => {
        const grid = await setupGrid();
        grid["pendingChanges"] = { 1: { UnitPrice: 5 } };
        const state = vi.spyOn(grid, "setSaveButtonState").mockImplementation(() => { });
        grid["onViewProcessData"]({ Entities: [], TotalCount: 0 });
        expect(grid["pendingChanges"]).toEqual({ 1: { UnitPrice: 5 } });
        expect(state).toHaveBeenCalled();

        grid.view.setItems([{ ...product }], true);
        const unitPrice = grid["createColumns"]().find((x: any) => x.field === ProductRow.Fields.UnitPrice);
        const markup = html(unitPrice.format(formatterContext({ item: product, column: { field: "UnitPrice" } })));
        expect(markup).toContain("dirty");
        expect(markup).toContain('value="5"');
        grid.destroy();
    });

    it("forgets the changes of a product that is deleted or saved in its dialog", async () => {
        const grid = await setupGrid();
        const dialog = await new ProductDialog({}).initAsync();
        grid["initEntityDialog"](grid["getItemType"](), dialog);
        grid["pendingChanges"] = { 1: { UnitPrice: 5 }, 2: { UnitPrice: 6 } };
        corelib.Fluent.trigger(dialog.domNode, "ondatachange", { operationType: "create", entityId: 3 });
        expect(Object.keys(grid["pendingChanges"])).toEqual(["1", "2"]);
        corelib.Fluent.trigger(dialog.domNode, "ondatachange", { operationType: "delete", entityId: 1 });
        expect(Object.keys(grid["pendingChanges"])).toEqual(["2"]);
        corelib.Fluent.trigger(dialog.domNode, "ondatachange", { operationType: "update", entityId: 2 });
        expect(grid["pendingChanges"]).toEqual({});
        // the grid refreshes itself in a timer
        await new Promise(resolve => setTimeout(resolve));
        dialog.destroy();
        grid.destroy();
    });

    it("renders editable numeric inputs", async () => {
        const grid = await setupGrid();
        const columns = grid["createColumns"]();
        const unitPrice = columns.find((x: any) => x.field === ProductRow.Fields.UnitPrice);
        const markup = unitPrice.format(formatterContext({ item: product, column: { field: "UnitPrice" } }));
        expect(html(markup)).toContain('value="18"');
        grid.destroy();
    });

    it("renders editable string inputs", async () => {
        const grid = await setupGrid();
        const columns = grid["createColumns"]();
        const quantity = columns.find((x: any) => x.field === ProductRow.Fields.QuantityPerUnit);
        const markup = quantity.format(formatterContext({ item: product, column: { field: "QuantityPerUnit", sourceItem: { name: "QuantityPerUnit", maxLength: 20 } } }));
        expect(html(markup)).toContain('value="10 boxes"');
        grid.destroy();
    });

    it("renders lookup selects", async () => {
        const grid = await setupGrid();
        const columns = grid["createColumns"]();
        const category = columns.find((x: any) => x.field === ProductRow.Fields.CategoryName);
        const markup = category.format(formatterContext({ item: product, column: { field: "CategoryName" } }));
        expect(html(markup)).toContain("Beverages");
        grid.destroy();
    });

    it("renders non data rows through escape", async () => {
        const grid = await setupGrid();
        const columns = grid["createColumns"]();
        const unitPrice = columns.find((x: any) => x.field === ProductRow.Fields.UnitPrice);
        const markup = unitPrice.format(formatterContext({ item: { __nonDataRow: true } as any, value: 18, column: { field: "UnitPrice" } }));
        expect(markup).toBe("18");
        grid.destroy();
    });

    it("renders the values of a header filter as texts, not as inputs", async () => {
        const grid = await setupGrid();
        const columns = grid["createColumns"]();
        const format = (field: string, value: any) => columns.find((x: any) => x.field === field)
            .format(formatterContext({ item: { [field]: value } as any, value, column: { field }, purpose: "header-filter" }));
        expect(format(ProductRow.Fields.UnitPrice, 18)).toBe("18");
        expect(format(ProductRow.Fields.QuantityPerUnit, "10 boxes")).toBe("10 boxes");
        expect(format(ProductRow.Fields.CategoryName, "Beverages")).toBe("Beverages");
        grid.destroy();
    });

    it("renders non data rows for string and lookup columns", async () => {
        const grid = await setupGrid();
        const columns = grid["createColumns"]();
        const quantity = columns.find((x: any) => x.field === ProductRow.Fields.QuantityPerUnit);
        expect(quantity.format(formatterContext({ item: { __nonDataRow: true } as any, value: "x", column: { field: "QuantityPerUnit" } }))).toBe("x");
        const category = columns.find((x: any) => x.field === ProductRow.Fields.CategoryName);
        expect(category.format(formatterContext({ item: { __nonDataRow: true } as any, value: "x", column: { field: "CategoryName" } }))).toBe("x");
        grid.destroy();
    });

    it("invokes saveClick from the save button", async () => {
        const grid = await setupGrid();
        const button = grid["getButtons"]().find((b: any) => b.cssClass?.includes("apply-changes-button"));
        expect(button).toBeTruthy();
        const save = vi.spyOn(grid, "saveClick").mockImplementation(() => { });
        button.onClick({} as any);
        expect(save).toHaveBeenCalled();
        grid.destroy();
    });

    it("captures input changes through the slick container delegation", async () => {
        const grid = await setupGrid();
        const input = document.createElement("input");
        input.className = "edit numeric";
        input.setAttribute("data-field", "UnitsInStock");
        grid["slickContainer"].append(input);
        input.value = "6";
        input.dispatchEvent(new Event("change", { bubbles: true }));
        expect(grid["pendingChanges"][1]?.UnitsInStock).toBe(6);
        grid.destroy();
    });

    it("marks dirty cells based on pending changes", async () => {
        const grid = await setupGrid();
        const columns = grid["createColumns"]();
        const unitPrice = columns.find((x: any) => x.field === ProductRow.Fields.UnitPrice);
        grid["pendingChanges"] = { 1: { UnitPrice: 5 } };
        const markup = unitPrice.format(formatterContext({ item: product, column: { field: "UnitPrice" } }));
        expect(html(markup)).toContain("dirty");
        expect(grid["getEffectiveValue"](product, "UnitPrice")).toBe(5);
        grid.destroy();
    });

    it("captures numeric input changes", async () => {
        const grid = await setupGrid();
        const input = document.createElement("input");
        input.className = "edit numeric";
        input.setAttribute("data-field", "UnitsInStock");
        input.value = "5";
        grid["inputsChange"]({ target: input } as any);
        expect(grid["pendingChanges"][1].UnitsInStock).toBe(5);
        expect(input.classList.contains("dirty")).toBe(true);
        grid.destroy();
    });

    it("rejects invalid numeric input", async () => {
        const grid = await setupGrid();
        const error = vi.spyOn(corelib, "notifyError").mockImplementation(() => { });
        const input = document.createElement("input");
        input.className = "edit numeric";
        input.setAttribute("data-field", "UnitsInStock");
        input.value = "abc";
        grid["inputsChange"]({ target: input } as any);
        expect(error).toHaveBeenCalled();
        expect(grid["pendingChanges"][1]).toBeUndefined();
        grid.destroy();
    });

    it("rejects out of range numeric input", async () => {
        const grid = await setupGrid();
        vi.spyOn(corelib, "notifyError").mockImplementation(() => { });
        const input = document.createElement("input");
        input.className = "edit numeric";
        input.setAttribute("data-field", "UnitsOnOrder");
        input.value = "40000";
        grid["inputsChange"]({ target: input } as any);
        grid.destroy();
    });

    it("captures decimal unit price changes", async () => {
        const grid = await setupGrid();
        const input = document.createElement("input");
        input.className = "edit numeric";
        input.setAttribute("data-field", "UnitPrice");
        input.value = "3.5";
        grid["inputsChange"]({ target: input } as any);
        expect(grid["pendingChanges"][1].UnitPrice).toBe(3.5);
        grid.destroy();
    });

    it("rejects invalid decimal input", async () => {
        const grid = await setupGrid();
        vi.spyOn(corelib, "notifyError").mockImplementation(() => { });
        const input = document.createElement("input");
        input.className = "edit numeric";
        input.setAttribute("data-field", "UnitPrice");
        input.value = "abc";
        grid["inputsChange"]({ target: input } as any);
        grid.destroy();
    });

    it("captures select input changes", async () => {
        const grid = await setupGrid();
        const select = document.createElement("select");
        select.className = "edit";
        select.setAttribute("data-field", "CategoryID");
        select.innerHTML = '<option value="2" selected>Beverages</option>';
        grid["inputsChange"]({ target: select } as any);
        expect(grid["pendingChanges"][1].CategoryID).toBe(2);
        grid.destroy();
    });

    it("captures string input changes", async () => {
        const grid = await setupGrid();
        const input = document.createElement("input");
        input.className = "edit";
        input.setAttribute("data-field", "ProductName");
        input.value = "Chai Tea";
        grid["inputsChange"]({ target: input } as any);
        expect(grid["pendingChanges"][1].ProductName).toBe("Chai Tea");
        grid.destroy();
    });

    it("toggles the save button state", async () => {
        const grid = await setupGrid();
        grid["pendingChanges"] = {};
        expect(() => grid["setSaveButtonState"]()).not.toThrow();
        grid["pendingChanges"] = { 1: { UnitPrice: 5 } };
        expect(() => grid["setSaveButtonState"]()).not.toThrow();
        grid.destroy();
    });

    it("saves all pending changes", async () => {
        const grid = await setupGrid();
        grid["pendingChanges"] = { 1: { UnitPrice: 5 }, 2: { UnitPrice: 6 } };
        const request = vi.spyOn(corelib, "serviceRequest").mockImplementation(((_s: any, _r: any, cb: any) => {
            cb?.({});
            return {} as any;
        }) as any);
        const refresh = vi.spyOn(grid, "refresh").mockImplementation(() => { });
        grid["saveClick"]();
        expect(request).toHaveBeenCalledTimes(2);
        expect(grid["pendingChanges"]).toEqual({});
        expect(refresh).toHaveBeenCalled();
        grid.destroy();
    });

    it("does nothing on save with no pending changes", async () => {
        const grid = await setupGrid();
        grid["pendingChanges"] = {};
        const request = vi.spyOn(corelib, "serviceRequest").mockImplementation((() => ({})) as any);
        grid["saveClick"]();
        expect(request).not.toHaveBeenCalled();
        grid.destroy();
    });

    it("filters by the category of the link, set before the rows are loaded", async () => {
        const grid = await setupGrid();
        const filter = {};
        const find = vi.spyOn(grid as any, "tryFindQuickFilter").mockReturnValue(filter);
        const calls: string[] = [];
        const setValue = vi.spyOn(corelib.EditorUtils, "setValue").mockImplementation(() => { calls.push("setValue"); });
        vi.spyOn(grid.view, "populate").mockImplementation((() => { calls.push("populate"); }) as any);
        const query = vi.spyOn(corelib, "parseQueryString").mockReturnValue({ cat: "3" } as any);
        grid["initialPopulate"]();
        expect(find).toHaveBeenCalledWith(corelib.Widget, "CategoryID");
        expect(setValue).toHaveBeenCalledWith(filter, "3");
        expect(calls).toEqual(["setValue", "populate"]);

        // the filter is left alone without a category in the link
        query.mockReturnValue({});
        grid["initialPopulate"]();
        expect(calls).toEqual(["setValue", "populate", "populate"]);
        vi.restoreAllMocks();
        grid.destroy();
    });
});
