import * as corelib from "@serenity-is/corelib";
import { CustomerRow, CustomerService, OrderDialog, OrderGrid } from "@serenity-is/demo.northwind";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, mockRowLookup, unmockFetch, waitForAjaxRequests } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { OtherFormInTabDialog, OtherFormInTabGrid } from "../../../Modules/Dialogs/TwoForms/OtherFormInTab/OtherFormInTabPage";
import { mockSampleGrid } from "../../mock-sample-grid";

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    mockRowLookup(CustomerRow, [{ CustomerID: "ALFKI", CompanyName: "Alfreds" }, { CustomerID: "ANATR", CompanyName: "Ana Trujillo" }]);
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }), [CustomerService.Methods.Retrieve]: () => ({ Entity: { CustomerID: "ALFKI", CompanyName: "Alfreds" } }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(async () => {
    await waitForAjaxRequests();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

async function createWrapper() {
    const wrapper = await new EntityDialogWrapper(new OtherFormInTabDialog({})).initAsync();
    return wrapper;
}

async function close(wrapper: EntityDialogWrapper<any>) {
    await waitForAjaxRequests();
    wrapper.actual.destroy();
}

function mockRetrieve() {
    return vi.spyOn(CustomerService, "Retrieve").mockImplementation(((request: any, onSuccess: any) => {
        onSuccess({ Entity: { CustomerID: "ALFKI", CompanyName: "Alfreds" } });
        return Promise.resolve({}) as any;
    }) as any);
}

describe("OtherFormInTabPage", () => {
    it("initializes the grid page and opens the first record", () => {
        const grid = mockSampleGrid();
        const init = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        initPage();
        expect(init).toHaveBeenCalledWith(OtherFormInTabGrid);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.editItem).toHaveBeenCalledWith(1);
    });
});

describe("OtherFormInTabGrid", () => {
    it("extends the order grid and uses the custom dialog", () => {
        const grid = new OtherFormInTabGrid({});
        expect(grid instanceof OrderGrid).toBe(true);
        expect(grid["getDialogType"]()).toBe(OtherFormInTabDialog);
        grid.destroy();
    });
});

describe("OtherFormInTabDialog", () => {
    it("extends the order dialog and renders tabs", async () => {
        const wrapper = await createWrapper();
        expect(wrapper.actual instanceof OrderDialog).toBe(true);
        expect(wrapper.actual["renderContents"]()).toBeTruthy();
        await close(wrapper);
    });

    it("exposes the customer id", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = 5 as any;
        expect(wrapper.actual.customerId).toBe(5);
        await close(wrapper);
    });

    it("loads an empty customer grid when no customer is selected", async () => {
        const wrapper = await createWrapper();
        const load = vi.spyOn(wrapper.actual["customerPropertyGrid"], "load");
        wrapper.actual["form"].CustomerID.value = null;
        wrapper.actual["form"].CustomerID.element.trigger("change");
        expect(load).toHaveBeenCalled();
        await close(wrapper);
    });

    it("retrieves the customer when a customer is selected", async () => {
        const wrapper = await createWrapper();
        const retrieve = mockRetrieve();
        const load = vi.spyOn(wrapper.actual["customerPropertyGrid"], "load");
        wrapper.actual["form"].CustomerID.value = "ALFKI";
        wrapper.actual["form"].CustomerID.element.trigger("change");
        await vi.waitFor(() => expect(retrieve).toHaveBeenCalled(), { timeout: 5000 });
        expect(retrieve).toHaveBeenCalledWith({ EntityId: "ALFKI" }, expect.any(Function));
        expect(load).toHaveBeenCalledWith(expect.objectContaining({ CustomerID: "ALFKI" }));
        await close(wrapper);
    });

    it("disables the customer tab on load when there is no customer", async () => {
        const wrapper = await createWrapper();
        mockRetrieve();
        const setDisabled = vi.spyOn(corelib.TabsExtensions, "setDisabled");
        wrapper.actual["loadEntity"]({ OrderID: 1 } as any);
        await vi.waitFor(() => expect(setDisabled).toHaveBeenCalled(), { timeout: 5000 });
        expect(setDisabled).toHaveBeenCalledWith(wrapper.actual["tabs"], "Customer", true);
        await close(wrapper);
    });

    it("saves the customer details", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = "ALFKI";
        wrapper.actual["loadedCustomerId"] = "ALFKI";
        vi.spyOn(wrapper.actual["customerValidator"], "form").mockReturnValue(true);
        const update = vi.spyOn(CustomerService, "Update").mockImplementation(((request: any, onSuccess: any) => {
            onSuccess({});
            return Promise.resolve({}) as any;
        }) as any);
        const reload = vi.spyOn(corelib, "reloadLookup").mockImplementation((() => ({})) as any);
        const notify = vi.spyOn(corelib, "notifySuccess").mockImplementation((() => ({})) as any);

        wrapper.actual["customerSaveClick"]();

        expect(update).toHaveBeenCalledWith(expect.objectContaining({ EntityId: "ALFKI" }), expect.any(Function));
        expect(reload).toHaveBeenCalled();
        expect(notify).toHaveBeenCalled();
        await close(wrapper);
    });

    it("doesn't save the details of the previous customer into the one that is just selected", async () => {
        const wrapper = await createWrapper();
        const answers: Record<string, (response: any) => void> = {};
        vi.spyOn(CustomerService, "Retrieve").mockImplementation(((request: any, onSuccess: any) => {
            answers[request.EntityId] = onSuccess;
            return Promise.resolve({}) as any;
        }) as any);
        const update = vi.spyOn(CustomerService, "Update").mockImplementation((() => Promise.resolve({})) as any);
        const customer = () => { const c: CustomerRow = {}; wrapper.actual["customerPropertyGrid"].save(c); return c; };
        const select = (id: string) => {
            wrapper.actual["form"].CustomerID.value = id;
            wrapper.actual["form"].CustomerID.element.trigger("change");
        };

        select("ALFKI");
        answers["ALFKI"]({ Entity: { CustomerID: "ALFKI", CompanyName: "Alfreds" } });
        expect(customer().CompanyName).toBe("Alfreds");

        select("ANATR");
        expect(customer().CompanyName).toBeFalsy();
        wrapper.actual["customerSaveClick"]();
        expect(update).not.toHaveBeenCalled();

        // the ones that come late are of another customer
        answers["ALFKI"]({ Entity: { CustomerID: "ALFKI", CompanyName: "Alfreds" } });
        expect(customer().CompanyName).toBeFalsy();
        answers["ANATR"]({ Entity: { CustomerID: "ANATR", CompanyName: "Ana Trujillo" } });
        expect(customer().CompanyName).toBe("Ana Trujillo");
        await close(wrapper);
    });

    it("does not save the customer when validation fails", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = "ALFKI";
        wrapper.actual["loadedCustomerId"] = "ALFKI";
        vi.spyOn(wrapper.actual["customerValidator"], "form").mockReturnValue(false);
        const update = vi.spyOn(CustomerService, "Update").mockImplementation((() => Promise.resolve({})) as any);
        wrapper.actual["customerSaveClick"]();
        expect(update).not.toHaveBeenCalled();
        await close(wrapper);
    });

    it("does not save when there is no customer selected", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = null;
        const update = vi.spyOn(CustomerService, "Update").mockImplementation((() => Promise.resolve({})) as any);
        wrapper.actual["customerSaveClick"]();
        expect(update).not.toHaveBeenCalled();
        await close(wrapper);
    });
});
