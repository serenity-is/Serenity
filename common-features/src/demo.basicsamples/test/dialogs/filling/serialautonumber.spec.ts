import * as corelib from "@serenity-is/corelib";
import { CustomerDialog, CustomerGrid, CustomerService } from "@serenity-is/demo.northwind";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, unmockFetch, waitUntil } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { SerialAutoNumberDialog, SerialAutoNumberGrid } from "../../../Modules/Dialogs/Filling/SerialAutoNumber/SerialAutoNumberPage";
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

let lastOnSuccess: any;
function lastCallSpy() {
    return vi.spyOn(CustomerService, "GetNextNumber").mockImplementation(((request: any, onSuccess: any) => {
        lastOnSuccess = onSuccess;
        return Promise.resolve({}) as any;
    }) as any);
}

describe("SerialAutoNumberPage", () => {
    it("initializes the grid page and opens a new record", () => {
        const grid = mockSampleGrid();
        const init = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        initPage();
        expect(init).toHaveBeenCalledWith(SerialAutoNumberGrid);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.addButtonClick).toHaveBeenCalledOnce();
    });
});

describe("SerialAutoNumberGrid", () => {
    it("extends the customer grid and uses the custom dialog", () => {
        const grid = new SerialAutoNumberGrid({});
        expect(grid instanceof CustomerGrid).toBe(true);
        expect(grid["getDialogType"]()).toBe(SerialAutoNumberDialog);
        grid.destroy();
    });
});

describe("SerialAutoNumberDialog", () => {
    it("extends the customer dialog", async () => {
        const dialog = await new SerialAutoNumberDialog({}).initAsync();
        expect(dialog instanceof CustomerDialog).toBe(true);
        dialog.destroy();
    });

    it("gets the next number for a new record and applies the serial", async () => {
        const getNext = lastCallSpy();
        const wrapper = new EntityDialogWrapper(new SerialAutoNumberDialog({}));
        wrapper.actual.loadNewAndOpenDialog();
        await waitUntil(() => !!lastOnSuccess);

        expect(getNext).toHaveBeenCalledWith({ Prefix: "C", Length: 5 }, expect.any(Function));
        lastOnSuccess({ Serial: "C00001" });
        expect(wrapper.actual["form"].CustomerID.value).toBe("C00001");
        wrapper.actual.destroy();
    });

    it("doesn't take the number it fills in as a change of the user", async () => {
        lastCallSpy();
        const guard = corelib.EntityDialog.defaultOptions.unsavedChangesGuard;
        corelib.EntityDialog.defaultOptions.unsavedChangesGuard = true;
        try {
            const dialog = new EntityDialogWrapper(new SerialAutoNumberDialog({})).actual;
            dialog.loadNewAndOpenDialog();
            await waitUntil(() => !!lastOnSuccess);
            lastOnSuccess({ Serial: "C0001" });
            expect(dialog.hasUnsavedChanges()).toBe(false);

            dialog["form"].CompanyName.value = "Acme";
            expect(dialog.hasUnsavedChanges()).toBe(true);
            lastOnSuccess({ Serial: "C0002" });
            expect(dialog.hasUnsavedChanges()).toBe(true);
            dialog.destroy();
        }
        finally {
            corelib.EntityDialog.defaultOptions.unsavedChangesGuard = guard;
        }
    });

    it("doesn't ask about the number without the guard of the unsaved changes either", async () => {
        lastCallSpy();
        const dialog = new EntityDialogWrapper(new SerialAutoNumberDialog({})).actual;
        dialog.loadNewAndOpenDialog();
        await waitUntil(() => !!lastOnSuccess);
        const leave = () => window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
        // only this one, as the dialogs of the other tests still listen to the window
        vi.spyOn(corelib.Fluent, "isVisibleLike").mockImplementation(el => el === dialog.domNode);

        lastOnSuccess({ Serial: "C0001" });
        expect(leave()).toBe(true);
        dialog["form"].CompanyName.value = "Acme";
        expect(leave()).toBe(false);
        dialog.destroy();
    });

    it("gets the next number when a letter key is pressed", async () => {
        lastCallSpy();
        const wrapper = new EntityDialogWrapper(new SerialAutoNumberDialog({}));
        wrapper.actual.loadNewAndOpenDialog();
        await waitUntil(() => !!lastOnSuccess);

        const getNext = vi.spyOn(wrapper.actual as any, "getNextNumber");
        const el = wrapper.actual["form"].CustomerID.element[0] as HTMLInputElement;
        el.dispatchEvent(new KeyboardEvent("keyup", { key: "A", bubbles: true }));
        expect(getNext).toHaveBeenCalledTimes(1);
        el.dispatchEvent(new KeyboardEvent("keyup", { key: "1", bubbles: true }));
        expect(getNext).toHaveBeenCalledTimes(1);
        el.dispatchEvent(new KeyboardEvent("keyup", { key: "a", bubbles: true }));
        expect(getNext).toHaveBeenCalledTimes(2);
        wrapper.actual.destroy();
    });

    it("doesn't take the names of the other keys as letters", async () => {
        lastCallSpy();
        const wrapper = new EntityDialogWrapper(new SerialAutoNumberDialog({}));
        wrapper.actual.loadNewAndOpenDialog();
        await waitUntil(() => !!lastOnSuccess);

        const getNext = vi.spyOn(wrapper.actual as any, "getNextNumber");
        for (const key of ["Backspace", "Delete", "Tab", "Shift", "Home", "ArrowLeft"])
            wrapper.actual["form"].CustomerID.element[0].dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
        expect(getNext).not.toHaveBeenCalled();
        wrapper.actual.destroy();
    });

    it("ignores a number that comes after the user has typed something else", async () => {
        lastCallSpy();
        const wrapper = new EntityDialogWrapper(new SerialAutoNumberDialog({}));
        wrapper.actual.loadNewAndOpenDialog();
        await waitUntil(() => !!lastOnSuccess);

        wrapper.actual["form"].CustomerID.value = "ALFKI";
        lastOnSuccess({ Serial: "C0001" });
        expect(wrapper.actual["form"].CustomerID.value).toBe("ALFKI");
        wrapper.actual.destroy();
    });

    it("does not fetch a number for longer values", async () => {
        const getNext = lastCallSpy();
        const wrapper = new EntityDialogWrapper(new SerialAutoNumberDialog({}));
        wrapper.actual.loadNewAndOpenDialog();
        await waitUntil(() => !!lastOnSuccess);

        wrapper.actual["form"].CustomerID.value = "ALF";
        getNext.mockClear();
        wrapper.actual["getNextNumber"]();
        expect(getNext).not.toHaveBeenCalled();
        wrapper.actual.destroy();
    });

    it("uses the typed prefix when a single character is present", async () => {
        const getNext = lastCallSpy();
        const wrapper = new EntityDialogWrapper(new SerialAutoNumberDialog({}));
        wrapper.actual.loadNewAndOpenDialog();
        await waitUntil(() => !!lastOnSuccess);

        wrapper.actual["form"].CustomerID.value = "a";
        getNext.mockClear();
        wrapper.actual["getNextNumber"]();
        expect(getNext).toHaveBeenCalledWith({ Prefix: "A", Length: 5 }, expect.any(Function));
        lastOnSuccess({ Serial: "A00001" });
        expect(wrapper.actual["form"].CustomerID.value).toBe("A00001");
        wrapper.actual.destroy();
    });
});
