import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent, setScriptData, TranslationConfig, type PropertyItem } from "../../base";
import { EntityGrid } from "../datagrid/entitygrid";
import { LookupEditor } from "../editors/lookupeditor";
import { StringEditor } from "../editors/stringeditor";
import { tryGetWidget, Widget } from "../widgets/widget";
import { BaseDialog } from "./basedialog";
import { EntityDialog } from "./entitydialog";
import { PropertyDialog } from "./propertydialog";

// used by its name
void StringEditor;

const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

const items: PropertyItem[] = [{ name: "Name", editorType: "String", localizable: true }, { name: "Note", editorType: "String" }];

class RecordDialog extends EntityDialog<any, any> {
    protected override getPropertyItemsData() { return { items: items.map(x => ({ ...x })), additionalItems: [] as PropertyItem[] }; }
    protected override async getPropertyItemsDataAsync() { return this.getPropertyItemsData(); }
    protected override getIdProperty() { return "ID"; }
    protected override getService() { return "Test/Record"; }
    protected override getLanguages() { return [{ id: "de", text: "German" }, { id: "fr", text: "French" }]; }
    protected override getConcurrencyVersionProperty() { return "Version"; }
}

interface Request {
    method: string;
    body: any;
    answer: (response: any) => Promise<void>;
    fail: () => Promise<void>;
}

/** The requests that are not answered yet, which the tests answer themselves. */
let requests: Request[];

beforeEach(() => {
    requests = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((url: any, init: any) => new Promise((resolve, reject) => {
        requests.push({
            method: String(url).split("/").pop(),
            body: JSON.parse(init.body),
            answer: async response => {
                resolve(new Response(JSON.stringify(response), { status: 200, headers: { "content-type": "application/json" } }));
                await wait(1);
            },
            fail: async () => {
                reject(new TypeError("Failed to fetch"));
                await wait(1);
            }
        });
    }));
    vi.spyOn(window, "alert").mockImplementation(() => { });
});

afterEach(async () => {
    await wait();
    EntityDialog.defaultOptions.unsavedChangesGuard = null;
    TranslationConfig.translateTexts = null;
    Fluent(document.body).empty();
    vi.restoreAllMocks();
});

const last = () => requests[requests.length - 1];

async function open(id = 1, entity: any = { ID: id, Name: "a", Note: "b", Version: "v1" }) {
    const dialog: any = await new RecordDialog({}).initAsync();
    dialog.loadByIdAndOpenDialog(id, true);
    await last().answer({ Entity: entity });
    return dialog;
}

const click = (dialog: any, button: string) => (dialog[button].getNode() as HTMLElement).click();
const isShown = (dialog: any, button: string) => {
    const node = dialog[button].getNode() as HTMLElement;
    return !node.hidden && getComputedStyle(node).display !== "none";
};

describe("EntityDialog translations", () => {
    async function translate(dialog: any, answer: any = { Localizations: { de: { Name: "Alt" } } }) {
        click(dialog, "localizerButton");
        answer ? await last().answer(answer) : await last().fail();
    }

    const translation = (dialog: any) => dialog.localizer.grid.domNode.querySelector("input[name='de$Name']") as HTMLInputElement;

    it("goes back to the form when they can't be loaded, and doesn't save them as empty", async () => {
        const dialog = await open();
        await translate(dialog, null);
        expect(dialog.localizerButton.hasClass("pressed")).toBe(false);
        expect(dialog.localizerButton.getNode().getAttribute("aria-pressed")).toBe("false");
        expect(isShown(dialog, "saveAndCloseButton")).toBe(true);
        expect(dialog.getSaveRequest().Localizations).toBeUndefined();

        await translate(dialog);
        expect(translation(dialog).value).toBe("Alt");
    });

    it("doesn't save them as empty when the user goes back before they are loaded", async () => {
        const dialog = await open();
        click(dialog, "localizerButton");
        click(dialog, "localizerButton");
        expect(dialog.getSaveRequest().Localizations).toBeUndefined();
    });

    it("doesn't use the ones of a record that was loaded before", async () => {
        const dialog = await open();
        click(dialog, "localizerButton");
        const request = last();
        dialog.loadResponse({ Entity: { ID: 2, Name: "x" } });
        await request.answer({ Localizations: { de: { Name: "Alt" } } });
        expect(translation(dialog).value).toBe("");
        expect(dialog.getSaveRequest().Localizations).toBeUndefined();
    });

    it("tells that there are unsaved changes when only a translation is changed", async () => {
        EntityDialog.defaultOptions.unsavedChangesGuard = true;
        const dialog = await open();
        await translate(dialog);
        expect(dialog.hasUnsavedChanges()).toBe(false);
        translation(dialog).value = "Neu";
        expect(dialog.hasUnsavedChanges()).toBe(true);
        click(dialog, "localizerButton");
        expect(dialog.hasUnsavedChanges()).toBe(true);
        expect(dialog.getSaveRequest().Localizations.de).toEqual({ Name: "Neu" });
        dialog.loadResponse({ Entity: { ID: 1 } });
        expect(dialog.hasUnsavedChanges()).toBe(false);
    });

    it("asks about them while they are edited, with the buttons to keep editing or to discard", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        EntityDialog.defaultOptions.unsavedChangesGuard = true;
        try {
            const dialog = await open();
            await translate(dialog);
            translation(dialog).value = "Neu";
            const button = (action: string) => dialog.footerTools.querySelector(`.tool-button[data-action='${action}']`) as HTMLElement;
            dialog.dialogClose();
            expect([button("keep-editing").hidden, button("discard-changes").hidden]).toEqual([false, false]);
            button("keep-editing").click();
            expect([button("keep-editing").hidden, button("discard-changes").hidden]).toEqual([true, true]);
            expect(isShown(dialog, "saveAndCloseButton")).toBe(false);
            expect(translation(dialog).value).toBe("Neu");
        }
        finally {
            EntityDialog.defaultOptions.buttonPlacement = null;
        }
    });

    it("keeps the save button hidden when the list is refreshed, and saves what is edited in any case", async () => {
        const dialog = await open();
        let changed: () => void;
        dialog.navigationSource = { getRecordPosition: () => ({ index: 0, total: 2 }), subscribeRecordsChanged: (x: any) => { changed = x; return () => { }; } };
        await translate(dialog);
        translation(dialog).value = "Neu";
        expect(isShown(dialog, "saveAndCloseButton")).toBe(false);
        changed();
        expect(isShown(dialog, "saveAndCloseButton")).toBe(false);
        expect(dialog.getSaveRequest().Localizations.de).toEqual({ Name: "Neu" });
    });

    it("has translate buttons that Enter in a field doesn't press", async () => {
        TranslationConfig.translateTexts = vi.fn(async () => ({ Translations: [{ TranslatedText: "Neu" }] })) as any;
        const dialog = await open();
        await translate(dialog);
        const button = translation(dialog).parentElement.querySelector("button");
        expect(button.type).toBe("button");
        const change = vi.fn();
        translation(dialog).addEventListener("change", change);
        button.click();
        await wait();
        expect(translation(dialog).value).toBe("Neu");
        expect(change).toHaveBeenCalled();
    });
});

describe("EntityDialog that is closed while it waits for the server", () => {
    it.each([["save", "Update", "update"], ["delete", "Delete", "delete"], ["undelete", "Undelete", "undelete"]])("tells the change after a %s", async (_, method, operationType) => {
        const dialog = await open();
        const changes: any[] = [];
        const node = dialog.domNode;
        Fluent.on(node, "ondatachange", (e: any) => changes.push(e.operationType));
        method === "Update" ? click(dialog, "saveAndCloseButton") :
            method === "Delete" ? dialog.doDelete(() => dialog.dialogClose("delete")) : dialog.undelete();
        await wait();
        const onClose = vi.fn();
        dialog.onClose(onClose);
        dialog.dialogClose();
        await wait(5);
        expect(last().method).toBe(method);
        await last().answer({ EntityId: 1 });
        await wait(5);
        expect(changes).toEqual([operationType]);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(dialog.domNode).toBeFalsy();
        expect(node.isConnected).toBe(false);
    });

    it("is destroyed when the save fails", async () => {
        const dialog = await open();
        dialog.save(() => { }).then(null, () => { });
        dialog.dialogClose();
        await wait(5);
        expect(dialog.domNode).toBeTruthy();
        await last().fail();
        await wait(5);
        expect(dialog.domNode).toBeFalsy();
    });

    it("doesn't read the record again after Apply Changes", async () => {
        const dialog = await open();
        click(dialog, "applyChangesButton");
        await wait();
        dialog.dialogClose();
        const save = last();
        expect(save.method).toBe("Update");
        await save.answer({ EntityId: 1 });
        expect(last()).toBe(save);
    });

    it("ignores a record that comes after it is closed", async () => {
        const dialog = await open();
        const callback = vi.fn(), fail = vi.fn();
        dialog.loadById(2, callback, fail);
        dialog.dialogClose();
        await wait(5);
        await last().answer({ Entity: { ID: 2 } });
        expect(callback).not.toHaveBeenCalled();
        expect(fail).not.toHaveBeenCalled();
    });
});

describe("EntityDialog that can't load", () => {
    class RecordGrid extends EntityGrid<any, any> {
        protected override getDialogType() { return RecordDialog as any; }
        protected override getItemType() { return "Test.Record"; }
        protected override getRowDefinition() { return { idProperty: "ID", localTextPrefix: "Test.Record" } as any; }
        protected override getColumns(): any[] { return []; }
        protected override populateWhenVisible() { return true; }
    }

    it("calls the fail callback", async () => {
        const dialog: any = await new RecordDialog({}).initAsync();
        const done = vi.fn(), fail = vi.fn();
        dialog.load(5, done, fail).then(null, () => { });
        await last().fail();
        expect(done).not.toHaveBeenCalled();
        expect(fail).toHaveBeenCalledTimes(1);
        // it can be used again
        expect(dialog.domNode).toBeTruthy();
    });

    it("leaves nothing in the page when a grid or a dropdown opened it", async () => {
        const process = (globalThis as any).process, ignore = () => { };
        process.on("unhandledRejection", ignore);
        try {
            const grid: any = await new RecordGrid({ element: document.body.appendChild(document.createElement("div")) } as any).initAsync();
            const count = document.body.children.length;
            grid.editItem(5);
            await wait();
            expect(document.body.children.length).toBe(count + 1);
            await last().fail();
            await wait();
            expect(document.body.children.length).toBe(count);

            const dialog: any = await new RecordDialog({}).initAsync();
            const editors = dialog.propertyGrid;
            dialog.loadByIdAndOpenDialog(5);
            await last().fail();
            expect(document.body.children.length).toBe(count);
            expect(editors.domNode).toBeFalsy();
        }
        finally {
            process.off("unhandledRejection", ignore);
        }
    });

    it("reads the saved record once when the next one can't be loaded", async () => {
        const dialog = await open();
        dialog.navigationSource = { getRecordPosition: () => ({ index: 0, total: 3, hasNext: true }), getAdjacentRecordId: () => 2 };
        const stayed = vi.fn();
        dialog.navigateRecordOr(1, stayed);
        await wait();
        await last().fail();
        expect(stayed).toHaveBeenCalledTimes(1);
    });
});

describe("copy of a record", () => {
    it("has no concurrency version, which an update has", async () => {
        const dialog = await open();
        expect(dialog.getSaveRequest().Entity.Version).toBe("v1");
        const copy: any = await new RecordDialog({}).initAsync();
        copy.loadEntityAndOpenDialog(dialog.getCloningEntity(), true);
        expect(copy.getSaveRequest().Entity).toEqual({ Name: "a", Note: "b" });
        // also for a dialog that makes its copies itself
        copy.loadResponse({ Entity: { Name: "a", Version: "v1" } });
        expect(copy.getSaveRequest().Entity.Version).toBeUndefined();
    });

    it("doesn't clear the dropdown whose dialog it was made in", async () => {
        setScriptData("Lookup.RecordDialogCopy", { items: [{ id: 1, text: "One" }, { id: 2, text: "Two" }], idField: "id", textField: "text" });
        const editor: any = new LookupEditor({ element: document.body.appendChild(document.createElement("input")), lookupKey: "RecordDialogCopy", inplaceAdd: true, dialogType: RecordDialog as any });
        await editor.initAsync();
        editor.updateItems = () => { };
        editor.editDialogDataChange = () => { };
        editor.value = "2";
        const opened: any[] = [];
        const onInit = (e: any) => opened.push(e.dialog);
        BaseDialog.onAfterInit.subscribe(onInit);
        try {
            editor.inplaceCreateClick({ target: document.body });
            await wait();
            await last().answer({ Entity: { ID: 2, Name: "Two" } });
            click(opened[0], "cloneButton");
            await wait();
            const bubbled = vi.fn();
            Fluent.on(opened[0].domNode, "ondatachange", bubbled);
            opened[1].save(() => { });
            await last().answer({ EntityId: 3 });
            // the dropdown handles it in a timer
            await vi.waitFor(() => expect(bubbled).toHaveBeenCalled());
            await wait(20);
            expect(editor.value).toBe("2");

            opened[0].doDelete(() => { });
            await last().answer({});
            await vi.waitFor(() => expect(editor.value).toBeFalsy());
        }
        finally {
            BaseDialog.onAfterInit.unsubscribe(onInit);
        }
    });
});

describe("errors while a dialog initializes", () => {
    const previous = Widget.defaultDeferInit;

    beforeEach(() => {
        Widget.defaultDeferInit = true;
        vi.spyOn(console, "error").mockImplementation(() => { });
    });

    afterEach(() => {
        Widget.defaultDeferInit = previous;
    });

    it("opens also when a handler of onAfterInit has an error", async () => {
        const handler = () => { throw new Error("handler"); };
        BaseDialog.onAfterInit.subscribe(handler);
        try {
            const dialog: any = new RecordDialog({}).init();
            dialog.loadEntityAndOpenDialog({ Name: "x" }, true);
            await dialog.initAsync();
            await wait();
            expect(dialog.dialog).toBeTruthy();
            expect(console.error).toHaveBeenCalled();
        }
        finally {
            BaseDialog.onAfterInit.unsubscribe(handler);
        }
    });

    it("rejects when the last step of the initialization has an error", async () => {
        class FailingWidget extends Widget<any> {
            protected override async deferredInit() { await super.deferredInit(); }
            deferredInitDone() { throw new Error("done"); }
        }
        await expect(new FailingWidget({}).initAsync()).rejects.toThrow("done");
    });

    it("tells that the connection is lost, and leaves no hidden dialog, when the form can't be loaded", async () => {
        vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 60000 });
        try {
            class NoFormDialog extends EntityDialog<any, any> { protected override getFormKey() { return "Test.NoSuchForm"; } }
            vi.mocked(fetch).mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
            const dialog: any = new NoFormDialog({}).init();
            const node = dialog.domNode as HTMLElement;
            const done = vi.fn();
            dialog.load({}, done);
            await expect(dialog.initAsync()).rejects.toThrow("Failed to fetch");
            await wait();
            expect(document.querySelectorAll("#toast-container .toast, .toast-container .toast").length).toBe(1);
            expect(done).not.toHaveBeenCalled();
            expect(node.isConnected).toBe(false);
            expect(tryGetWidget(node)).toBeNull();
        }
        finally {
            vi.useRealTimers();
        }
    });
});

describe("PropertyDialog", () => {
    class CellEditor extends StringEditor {
        static result: boolean = true;
        static calls = 0;
        async commitEdits() { CellEditor.calls++; return CellEditor.result; }
    }

    class CellDialog extends PropertyDialog<any, any> {
        ok = vi.fn();
        protected override getPropertyItemsData() { return { items: [{ name: "A", editorType: CellEditor as any }], additionalItems: [] as PropertyItem[] }; }
        protected override async getPropertyItemsDataAsync() { return this.getPropertyItemsData(); }
        protected override okClick() { this.ok(); }
    }

    it("finishes the edits in its editors before OK, and stays when they can't be", async () => {
        const dialog: any = await new CellDialog({}).initAsync();
        const press = async () => {
            dialog.getDialogButtons()[0].click(new Event("click", { cancelable: true }));
            await wait();
        };
        CellEditor.result = false;
        await press();
        expect(CellEditor.calls).toBe(1);
        expect(dialog.ok).not.toHaveBeenCalled();
        CellEditor.result = true;
        await press();
        expect(dialog.ok).toHaveBeenCalledTimes(1);
        dialog.destroy();
    });
});
