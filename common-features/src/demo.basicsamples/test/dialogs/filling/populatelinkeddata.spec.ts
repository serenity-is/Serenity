import * as corelib from "@serenity-is/corelib";
import { CustomerRow, CustomerService, OrderGrid, OrderRow, OrderService } from "@serenity-is/demo.northwind";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, mockRowLookup, unmockFetch, waitForAjaxRequests } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { PopulateLinkedDataDialog, PopulateLinkedDataGrid } from "../../../Modules/Dialogs/Filling/PopulateLinkedData/PopulateLinkedDataPage";
import { PopulateLinkedDataForm } from "../../../Modules/ServerTypes/Demo";
import { mockSampleGrid } from "../../mock-sample-grid";

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    mockRowLookup(CustomerRow, [{ CustomerID: "ALFKI", CompanyName: "Alfreds" }]);
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("PopulateLinkedDataPage", () => {
    it("initializes the grid page and opens the first record", () => {
        const grid = mockSampleGrid();
        const init = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        initPage();
        expect(init).toHaveBeenCalledWith(PopulateLinkedDataGrid);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.editItem).toHaveBeenCalledWith(1);
    });
});

describe("PopulateLinkedDataGrid", () => {
    it("extends the order grid and uses the custom dialog", () => {
        const grid = new PopulateLinkedDataGrid({});
        expect(grid instanceof OrderGrid).toBe(true);
        expect(grid["getDialogType"]()).toBe(PopulateLinkedDataDialog);
        grid.destroy();
    });
});

describe("PopulateLinkedDataDialog", () => {
    it("wires up form, row and service", async () => {
        const dialog = await new PopulateLinkedDataDialog({}).initAsync();
        expect(dialog["getFormKey"]()).toBe(PopulateLinkedDataForm.formKey);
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
        const dialog = await new PopulateLinkedDataDialog({}).initAsync();
        dialog.loadById(1);
        await fetchSpy.waitForMethod(OrderService.Methods.Retrieve);
        await vi.waitFor(() => expect(dialog["entityId"]).toBe(1));
        expect(dialog["getSaveEntity"]().DetailList.map(x => x.DetailID)).toEqual([1]);
        await waitForAjaxRequests();
        dialog.destroy();
    });

    it("adds default order dialog css classes", async () => {
        const dialog = await new PopulateLinkedDataDialog({}).initAsync();
        const css = dialog["getCssClass"]();
        expect(css).toContain("s-OrderDialog");
        expect(css).toContain("s-Demo-Northwind-OrderDialog");
        dialog.destroy();
    });

    it("populates linked fields from customer details", async () => {
        const wrapper = await new EntityDialogWrapper(new PopulateLinkedDataDialog({})).initAsync();
        wrapper.actual["setCustomerDetails"]({
            City: "Berlin",
            ContactName: "Maria",
            ContactTitle: "Sales",
            Country: "Germany",
            Fax: "030",
            Phone: "0302",
            Region: "West"
        });
        const form = wrapper.actual["form"] as PopulateLinkedDataForm;
        expect(form.CustomerCity.value).toBe("Berlin");
        expect(form.CustomerContactName.value).toBe("Maria");
        expect(form.CustomerContactTitle.value).toBe("Sales");
        expect(form.CustomerCountry.value).toBe("Germany");
        expect(form.CustomerFax.value).toBe("030");
        expect(form.CustomerPhone.value).toBe("0302");
        expect(form.CustomerRegion.value).toBe("West");
        wrapper.actual.destroy();
    });

    it("retrieves the customer on change", async () => {
        const wrapper = await new EntityDialogWrapper(new PopulateLinkedDataDialog({})).initAsync();
        const form = wrapper.actual["form"] as PopulateLinkedDataForm;
        form.CustomerID.value = "ALFKI";
        const retrieve = vi.spyOn(CustomerService, "Retrieve").mockImplementation(((request: any, onSuccess: any) => {
            onSuccess({ Entity: { CustomerID: "ALFKI", City: "Berlin" } });
            return Promise.resolve({}) as any;
        }) as any);
        form.CustomerID.element.trigger("change");
        expect(retrieve).toHaveBeenCalledWith({ EntityId: "ALFKI" }, expect.any(Function));
        expect(form.CustomerCity.value).toBe("Berlin");
        wrapper.actual.destroy();
    });

    it("clears linked fields when the customer is emptied", async () => {
        const wrapper = await new EntityDialogWrapper(new PopulateLinkedDataDialog({})).initAsync();
        const form = wrapper.actual["form"] as PopulateLinkedDataForm;
        form.CustomerID.value = null;
        const setDetails = vi.spyOn(wrapper.actual as any, "setCustomerDetails");
        form.CustomerID.element.trigger("change");
        expect(setDetails).toHaveBeenCalledWith({});
        wrapper.actual.destroy();
    });
});
