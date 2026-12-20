import { EventEmitter } from "@serenity-is/sleekgrid";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nonModalDialog, openSampleRecord } from "../../Modules/Samples/sample-dialogs";

function mockGrid(items: any[]) {
    const onDataLoaded = new EventEmitter();
    const opened: (() => void)[] = [];
    const dialog = { domNode: document.createElement("div"), onOpen: vi.fn((callback: () => void) => opened.push(callback)) };
    const initEntityDialog = vi.fn();
    const grid = {
        openDialogsAsPanel: null as boolean,
        domNode: document.createElement("div"),
        getView: () => ({ getItems: () => items, onDataLoaded }),
        itemId: (item: any) => item.ID,
        initEntityDialog,
        addButtonClick: vi.fn(() => grid.initEntityDialog("Order", dialog)),
        editItem: vi.fn(() => grid.initEntityDialog("Order", dialog))
    };
    return { grid, dialog, initEntityDialog, items, load: () => onDataLoaded.notify({}), open: () => opened.forEach(x => x()) };
}

beforeEach(() => {
    window.location.hash = "";
});

describe("openSampleRecord", () => {
    it("opens the first record as a panel", () => {
        const { grid } = mockGrid([{ ID: 5 }, { ID: 6 }]);
        openSampleRecord(grid as any);
        expect(grid.openDialogsAsPanel).toBe(true);
        expect(grid.editItem).toHaveBeenCalledExactlyOnceWith(5);
    });

    it("waits for the records, and opens one only for the first load", () => {
        const { grid, items, load } = mockGrid([]);
        openSampleRecord(grid as any);
        expect(grid.editItem).not.toHaveBeenCalled();
        items.push({ ID: 7 });
        load();
        load();
        expect(grid.editItem).toHaveBeenCalledExactlyOnceWith(7);
    });

    it("does nothing for an empty list, or a grid that is gone", () => {
        const empty = mockGrid([]);
        openSampleRecord(empty.grid as any);
        empty.load();
        expect(empty.grid.editItem).not.toHaveBeenCalled();

        const gone = mockGrid([]);
        openSampleRecord(gone.grid as any);
        gone.grid.domNode = null;
        gone.items.push({ ID: 1 });
        gone.load();
        expect(gone.grid.editItem).not.toHaveBeenCalled();
    });

    it("leaves the record in the address to the router", () => {
        window.location.hash = "#edit/3";
        const { grid } = mockGrid([{ ID: 5 }]);
        openSampleRecord(grid as any);
        openSampleRecord(grid as any, { isNew: true });
        expect(grid.editItem).not.toHaveBeenCalled();
        expect(grid.addButtonClick).not.toHaveBeenCalled();
    });

    it("can open a new record", () => {
        const { grid } = mockGrid([{ ID: 5 }]);
        openSampleRecord(grid as any, { isNew: true });
        expect(grid.addButtonClick).toHaveBeenCalledOnce();
        expect(grid.editItem).not.toHaveBeenCalled();
    });

    it("doesn't ask about the changes in the dialog it opens, only in the ones the user opens", () => {
        const { grid, dialog } = mockGrid([{ ID: 5 }]);
        openSampleRecord(grid as any);
        expect((dialog as any).hasUnsavedChanges()).toBe(false);

        delete (dialog as any).hasUnsavedChanges;
        grid.editItem();
        expect((dialog as any).hasUnsavedChanges).toBeUndefined();
    });

    it("calls onOpen after its own dialog opens, and not for the ones the user opens", () => {
        vi.useFakeTimers();
        try {
            const { grid, dialog, initEntityDialog, open } = mockGrid([{ ID: 5 }]);
            const onOpen = vi.fn();
            openSampleRecord(grid as any, { onOpen });
            expect(initEntityDialog).toHaveBeenCalledExactlyOnceWith("Order", dialog);
            expect(onOpen).not.toHaveBeenCalled();
            open();
            vi.runAllTimers();
            expect(onOpen).toHaveBeenCalledExactlyOnceWith(dialog);

            grid.editItem();
            expect(initEntityDialog).toHaveBeenCalledTimes(2);
            expect(dialog.onOpen).toHaveBeenCalledOnce();
        }
        finally {
            vi.useRealTimers();
        }
    });
});

describe("nonModalDialog", () => {
    it("lets the page be used, and keeps the other options", () => {
        const opt = nonModalDialog({ title: "A", dialogClass: "my-dialog", providerOptions: type => ({ type }) });
        expect(opt).toMatchObject({ title: "A", modal: false, dialogClass: "my-dialog s-non-modal" });
        expect(opt.providerOptions("bsmodal", opt)).toEqual({ type: "bsmodal", backdrop: false, focus: false });
        expect(opt.providerOptions("uidialog", opt)).toEqual({ type: "uidialog" });
    });

    it("stacks the dialogs that are open at the same time, and uses the place of a closed one again", () => {
        const open = () => {
            const el = document.body.appendChild(document.createElement("div"));
            el.className = "modal " + nonModalDialog({}).dialogClass;
            return el;
        };
        const dialogs = Array.from({ length: 7 }, open);
        try {
            expect(dialogs.map(x => x.className.replace("modal s-non-modal", "").trim())).toEqual(["", "s-non-modal-step-1",
                "s-non-modal-step-2", "s-non-modal-step-3", "s-non-modal-step-4", "", "s-non-modal-step-1"]);
            dialogs[2].remove();
            dialogs.push(open());
            expect(dialogs[7].className).toBe("modal s-non-modal s-non-modal-step-2");
        }
        finally {
            dialogs.forEach(x => x.remove());
        }
    });

    it("brings the clicked dialog to the front, and keeps the order of the others", () => {
        nonModalDialog({});
        const dialogs = [1065, 1075, 1085].map(zIndex => {
            const el = document.body.appendChild(document.createElement("div"));
            el.className = "modal s-non-modal";
            el.style.zIndex = String(zIndex);
            return el;
        });
        const order = () => dialogs.map(x => x.style.zIndex);
        const click = (el: HTMLElement) => el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        try {
            click(dialogs[0]);
            expect(order()).toEqual(["1085", "1065", "1075"]);
            click(document.body);
            click(dialogs[0]);
            expect(order()).toEqual(["1085", "1065", "1075"]);
            click(dialogs[2]);
            expect(order()).toEqual(["1075", "1065", "1085"]);
        }
        finally {
            dialogs.forEach(x => x.remove());
        }
    });

    it("places the dialog under the text of the sample, also when the window is resized", async () => {
        const info = document.body.appendChild(document.createElement("div"));
        info.className = "s-sample-info";
        let bottom = 200.4;
        vi.spyOn(info, "getBoundingClientRect").mockImplementation(() => ({ bottom }) as DOMRect);
        const top = () => document.documentElement.style.getPropertyValue("--s-sample-dialog-top");

        nonModalDialog({});
        await new Promise(resolve => requestAnimationFrame(resolve));
        expect(top()).toBe("213px");

        bottom = 240;
        window.dispatchEvent(new Event("resize"));
        expect(top()).toBe("252px");

        info.remove();
        window.dispatchEvent(new Event("resize"));
        expect(top()).toBe("12px");
    });
});
