import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setScriptData, type PropertyItemsData } from "../../base";
import { EntityDialog } from "../dialogs/entitydialog";
import { LookupEditor } from "./lookupeditor";
import { addCustomAttribute } from "../../base";
import { Attributes } from "../../types/attributes";
import { Widget } from "../widgets/widget";

const lookupData = { items: [{ id: 1, text: "One" }, { id: 2, text: "Two" }], idField: "id", textField: "text" };

function deferred() {
    let resolve: () => void;
    const promise = new Promise<void>(r => resolve = r);
    return { promise, resolve: () => resolve() };
}

let pending: ReturnType<typeof deferred>;
let syncCalls: number;
let defaultDeferInit: boolean;

beforeEach(() => {
    // the tests start with Widget.defaultDeferInit off, and the creators ask for deferring where they say so
    defaultDeferInit = Widget.defaultDeferInit;
    Widget.defaultDeferInit = false;
    setScriptData("Lookup.DeferredTest", lookupData);
    pending = deferred();
    syncCalls = 0;
    const getLookup = (LookupEditor.prototype as any).getLookup;
    vi.spyOn(LookupEditor.prototype as any, "getLookup").mockImplementation(function (this: any) {
        syncCalls++;
        return getLookup.call(this);
    });
    vi.spyOn(LookupEditor.prototype as any, "getLookupAsync").mockImplementation(function (this: any) {
        return pending.promise.then(() => getLookup.call(this));
    });
});

afterEach(() => {
    Widget.defaultDeferInit = defaultDeferInit;
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

const itemTexts = (editor: LookupEditor) => editor.items.map(x => x.text);

describe("LookupEditor deferring its initialization", () => {
    it("has its items when it is made, when nobody asks it to defer its initialization", () => {
        const editor = new LookupEditor({ lookupKey: "DeferredTest" });
        expect(itemTexts(editor)).toEqual(["One", "Two"]);
        editor.destroy();
    });

    it("loads its lookup asynchronously when its creator asks, and not synchronously before", async () => {
        const editor = new LookupEditor({ lookupKey: "DeferredTest", deferInit: true }).init();
        expect(editor.items).toEqual([]);
        expect(syncCalls).toBe(0);

        pending.resolve();
        await editor.initAsync();
        expect(itemTexts(editor)).toEqual(["One", "Two"]);
        editor.destroy();
    });

    it("a subclass initializes in its constructor unless it says so itself", () => {
        class MyLookupEditor extends LookupEditor { }
        const editor = new MyLookupEditor({ lookupKey: "DeferredTest", deferInit: true });
        expect(itemTexts(editor)).toEqual(["One", "Two"]);
        editor.destroy();
    });
});

describe("LookupEditor deferring its initialization, with a value set before its items", () => {
    it("keeps a value set while it loads its lookup, and applies it once it did", async () => {
        const editor = new LookupEditor({ lookupKey: "DeferredTest", deferInit: true }).init();
        editor.value = "2";
        expect(editor.value).toBe("2");
        pending.resolve();
        await editor.initAsync();
        expect(editor.value).toBe("2");
        expect(editor.text).toBe("Two");
        editor.destroy();
    });

    it("keeps the values of a multiple one", async () => {
        const editor = new LookupEditor({ lookupKey: "DeferredTest", deferInit: true, multiple: true }).init();
        editor.values = ["1", "2"];
        expect(editor.values).toEqual(["1", "2"]);
        pending.resolve();
        await editor.initAsync();
        expect(editor.values).toEqual(["1", "2"]);
        editor.destroy();
    });
});

describe("EntityDialog deferring its initialization and a lookup editor", () => {
    class DeferredDialog extends EntityDialog<any, any> {
        static { addCustomAttribute(this, Attributes.deferInit()); }
        protected override getIdProperty() { return "ID"; }
        protected override getPropertyItemsDataAsync(): Promise<PropertyItemsData> {
            return Promise.resolve({
                items: [{ name: "Category", editorType: LookupEditor, editorParams: { lookupKey: "DeferredTest" } }],
                additionalItems: []
            });
        }
    }

    it("waits for the lookup of its editor, so an entity loaded before gets its value with its items", async () => {
        const dialog = new DeferredDialog({});
        dialog.loadEntityAndOpenDialog({ ID: 1, Category: 2 });
        const ready = dialog.initAsync();

        // the initialization went as far as it can until the lookup is released
        await vi.waitFor(() => expect(LookupEditor.prototype["getLookupAsync"]).toHaveBeenCalled());
        expect(dialog.entityId).toBeUndefined();

        pending.resolve();
        await ready;
        await vi.waitFor(() => expect(dialog.entityId).toBe(1));
        const editor = (dialog as any).propertyGrid.get_editors()[0] as LookupEditor;
        expect(itemTexts(editor)).toEqual(["One", "Two"]);
        expect(editor.value).toBe("2");
        expect(syncCalls).toBe(1);
        dialog.dialogClose();
        dialog.destroy();
    });
});
