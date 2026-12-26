import * as corelib from "@serenity-is/corelib";
import { CustomerRow, CustomerService, OrderDialog, OrderGrid } from "@serenity-is/demo.northwind";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, mockRowLookup, unmockFetch, waitForAjaxRequests } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { OtherFormInTabOneBarGrid, OtherFormOneBarDialog } from "../../../Modules/Dialogs/TwoForms/OtherFormInTabOneBar/OtherFormInTabOneBarPage";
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
    const wrapper = await new EntityDialogWrapper(new OtherFormOneBarDialog({})).initAsync();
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

describe("OtherFormInTabOneBarPage", () => {
    it("initializes the grid page and opens the first record", () => {
        const grid = mockSampleGrid();
        const init = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        initPage();
        expect(init).toHaveBeenCalledWith(OtherFormInTabOneBarGrid);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.editItem).toHaveBeenCalledWith(1);
    });
});

describe("OtherFormInTabOneBarGrid", () => {
    it("extends the order grid and uses the custom dialog", () => {
        const grid = new OtherFormInTabOneBarGrid({});
        expect(grid instanceof OrderGrid).toBe(true);
        expect(grid["getDialogType"]()).toBe(OtherFormOneBarDialog);
        grid.destroy();
    });
});

describe("OtherFormOneBarDialog", () => {
    it("extends the order dialog and renders contents", async () => {
        const wrapper = await createWrapper();
        expect(wrapper.actual instanceof OrderDialog).toBe(true);
        expect(wrapper.actual["renderContents"]()).toBeTruthy();
        await close(wrapper);
    });

    it("exposes the customer id", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = 7 as any;
        expect(wrapper.actual.customerId).toBe(7);
        await close(wrapper);
    });

    it("handles customer change with and without an id", async () => {
        const wrapper = await createWrapper();
        const load = vi.spyOn(wrapper.actual["customerPropertyGrid"], "load");

        wrapper.actual["form"].CustomerID.value = null;
        wrapper.actual["form"].CustomerID.element.trigger("change");
        expect(load).toHaveBeenCalled();

        const retrieve = mockRetrieve();
        wrapper.actual["form"].CustomerID.value = "ALFKI";
        wrapper.actual["form"].CustomerID.element.trigger("change");
        await vi.waitFor(() => expect(retrieve).toHaveBeenCalled(), { timeout: 5000 });
        expect(retrieve).toHaveBeenCalled();
        await close(wrapper);
    });

    it("disables the customer tab on load", async () => {
        const wrapper = await createWrapper();
        mockRetrieve();
        const setDisabled = vi.spyOn(corelib.TabsExtensions, "setDisabled");
        wrapper.actual["loadEntity"]({ OrderID: 1 } as any);
        await vi.waitFor(() => expect(setDisabled).toHaveBeenCalled(), { timeout: 5000 });
        expect(setDisabled).toHaveBeenCalledWith(wrapper.actual["tabs"], "Customer", true);
        await close(wrapper);
    });

    it("saves only the order when there is no customer", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = null;
        const saveOrder = vi.spyOn(wrapper.actual as any, "saveOrder").mockImplementation((() => ({})) as any);
        const onSuccess = vi.fn();
        wrapper.actual["saveCustomer"](() => { }, onSuccess);
        expect(onSuccess).toHaveBeenCalledWith(null);
        expect(saveOrder).not.toHaveBeenCalled();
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
        const saveOrder = vi.fn();
        wrapper.actual["saveCustomer"](() => { }, saveOrder);
        expect(saveOrder).toHaveBeenCalledWith(null);
        expect(update).not.toHaveBeenCalled();

        // the ones that come late are of another customer
        answers["ALFKI"]({ Entity: { CustomerID: "ALFKI", CompanyName: "Alfreds" } });
        expect(customer().CompanyName).toBeFalsy();
        answers["ANATR"]({ Entity: { CustomerID: "ANATR", CompanyName: "Ana Trujillo" } });
        expect(customer().CompanyName).toBe("Ana Trujillo");
        await close(wrapper);
    });

    it("skips saving when customer validation fails", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = "ALFKI";
        wrapper.actual["loadedCustomerId"] = "ALFKI";
        vi.spyOn(wrapper.actual["customerValidator"], "form").mockReturnValue(false);
        const update = vi.spyOn(CustomerService, "Update").mockImplementation((() => Promise.resolve({})) as any);
        const onSuccess = vi.fn();
        wrapper.actual["saveCustomer"](() => { }, onSuccess);
        expect(update).not.toHaveBeenCalled();
        expect(onSuccess).not.toHaveBeenCalled();
        await close(wrapper);
    });

    it("saves the customer and notifies success", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = "ALFKI";
        wrapper.actual["loadedCustomerId"] = "ALFKI";
        vi.spyOn(wrapper.actual["customerValidator"], "form").mockReturnValue(true);
        const update = vi.spyOn(CustomerService, "Update").mockImplementation(((request: any, onSuccess: any) => {
            onSuccess({ EntityId: "ALFKI" });
            return Promise.resolve({}) as any;
        }) as any);
        vi.spyOn(corelib, "reloadLookup").mockImplementation((() => ({})) as any);
        const onSuccess = vi.fn();

        wrapper.actual["saveCustomer"](() => { }, onSuccess);

        expect(update).toHaveBeenCalledWith(expect.objectContaining({ EntityId: "ALFKI" }), expect.any(Function));
        expect(onSuccess).toHaveBeenCalledWith({ EntityId: "ALFKI" });
        await close(wrapper);
    });

    it("saveAll saves the order when there is no customer", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = null;
        const saveOrder = vi.spyOn(wrapper.actual as any, "saveOrder").mockImplementation((() => ({})) as any);
        wrapper.actual["saveAll"](() => { });
        expect(saveOrder).toHaveBeenCalled();
        await close(wrapper);
    });

    it("saveAll saves the customer then the order", async () => {
        const wrapper = await createWrapper();
        wrapper.actual["form"].CustomerID.value = "ALFKI";
        wrapper.actual["loadedCustomerId"] = "ALFKI";
        vi.spyOn(wrapper.actual["customerValidator"], "form").mockReturnValue(true);
        vi.spyOn(CustomerService, "Update").mockImplementation(((request: any, onSuccess: any) => {
            onSuccess({ EntityId: "ALFKI" });
            return Promise.resolve({}) as any;
        }) as any);
        vi.spyOn(corelib, "reloadLookup").mockImplementation((() => ({})) as any);
        const saveOrder = vi.spyOn(wrapper.actual as any, "saveOrder").mockImplementation((() => ({})) as any);
        wrapper.actual["saveAll"](() => { });
        expect(saveOrder).toHaveBeenCalled();
        await close(wrapper);
    });

    it("save delegates to saveAll", async () => {
        const wrapper = await createWrapper();
        const saveAll = vi.spyOn(wrapper.actual as any, "saveAll").mockImplementation((() => ({})) as any);
        wrapper.actual["save"](() => { });
        expect(saveAll).toHaveBeenCalled();
        await close(wrapper);
    });
});
