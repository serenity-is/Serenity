import * as corelib from "@serenity-is/corelib";
import { OrderDetailDialog, OrderGrid, OrderRow, OrderService, ProductRow } from "@serenity-is/demo.northwind";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, unmockFetch, waitForAjaxRequests } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, {
    FilteredLookupDetailEditor,
    FilteredLookupInDetailDialog,
    FilteredLookupInDetailGrid,
    FilteredLookupOrderDetailDialog
} from "../../../Modules/Editors/Lookups/FilteredLookupInDetail/FilteredLookupInDetailPage";
import { FilteredLookupInDetailForm } from "../../../Modules/ServerTypes/Demo";
import { mockSampleGrid } from "../../mock-sample-grid";

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("FilteredLookupInDetailPage", () => {
    it("initializes the grid page and opens the first record", () => {
        const grid = mockSampleGrid();
        const init = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        initPage();
        expect(init).toHaveBeenCalledWith(FilteredLookupInDetailGrid);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.editItem).toHaveBeenCalledWith(1);
    });
});

describe("FilteredLookupInDetailGrid", () => {
    it("extends the order grid and uses the custom dialog", () => {
        const grid = new FilteredLookupInDetailGrid({});
        expect(grid instanceof OrderGrid).toBe(true);
        expect(grid["getDialogType"]()).toBe(FilteredLookupInDetailDialog);
        grid.destroy();
    });
});

describe("FilteredLookupOrderDetailDialog", () => {
    it("sets the product cascade field and value", async () => {
        const dialog = await new FilteredLookupOrderDetailDialog({}).initAsync();
        expect(dialog instanceof OrderDetailDialog).toBe(true);
        expect(dialog["form"].ProductID.cascadeField).toBe(ProductRow.Fields.CategoryID);
        dialog.categoryID = 3;
        dialog["beforeLoadEntity"]({});
        expect(dialog["form"].ProductID.cascadeValue).toBe(3);
        dialog.destroy();
    });
});

describe("FilteredLookupDetailEditor", () => {
    it("uses the custom detail dialog", () => {
        const editor = new FilteredLookupDetailEditor({});
        expect(editor["getDialogType"]()).toBe(FilteredLookupOrderDetailDialog);
        editor.destroy();
    });

    it("passes the category id to the detail dialog", async () => {
        const editor = new FilteredLookupDetailEditor({});
        editor.categoryID = 7;
        const dialog = await new FilteredLookupOrderDetailDialog({}).initAsync();
        editor["initEntityDialog"](editor["getItemType"](), dialog);
        expect(dialog.categoryID).toBe(7);
        dialog.destroy();
        editor.destroy();
    });
});

describe("FilteredLookupInDetailDialog", () => {
    it("wires up form, row and service", async () => {
        const dialog = await new FilteredLookupInDetailDialog({}).initAsync();
        expect(dialog["getFormKey"]()).toBe(FilteredLookupInDetailForm.formKey);
        expect(dialog["getRowDefinition"]()).toBe(OrderRow);
        expect(dialog["getService"]()).toBe(OrderService.baseUrl);
        dialog.destroy();
    });

    it("asks for the lines of the order, which saving it without them would delete", async () => {
        const lines = [{ DetailID: 1, ProductID: 1, ProductName: "Chai", Quantity: 2, UnitPrice: 18, Discount: 0 }];
        const fetchSpy = mockFetch({
            "*": () => ({ Entities: [], TotalCount: 0 }),
            [OrderService.Methods.Retrieve]: args => ({
                Entity: { OrderID: 1, CustomerID: "ALFKI", ...(args.data.IncludeColumns?.includes("DetailList") && { DetailList: lines }) }
            })
        });
        const dialog = await new FilteredLookupInDetailDialog({}).initAsync();
        dialog.loadById(1);
        await fetchSpy.waitForMethod(OrderService.Methods.Retrieve);
        await vi.waitFor(() => expect(dialog["entityId"]).toBe(1));
        expect(dialog["getSaveEntity"]().DetailList.map(x => x.DetailID)).toEqual([1]);
        await waitForAjaxRequests();
        dialog.destroy();
    });

    it("passes the category id to the detail list on change", async () => {
        const wrapper = await new EntityDialogWrapper(new FilteredLookupInDetailDialog({})).initAsync();
        const form = wrapper.actual["form"];
        form.CategoryID.element.val("2");
        form.CategoryID.element.trigger("change");
        expect(form.DetailList.categoryID).toBe(2);
        wrapper.actual.destroy();
    });
});
