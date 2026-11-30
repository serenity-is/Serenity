import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setScriptData, type PropertyItemsData } from "../../base";
import { EntityDialog } from "../dialogs/entitydialog";
import { LookupEditor } from "./lookupeditor";

const lookupData = { items: [{ id: 1, text: "One" }, { id: 2, text: "Two" }], idField: "id", textField: "text" };

function deferred() {
    let resolve: () => void;
    const promise = new Promise<void>(r => resolve = r);
    return { promise, resolve: () => resolve() };
}

let pending: ReturnType<typeof deferred>;
let syncCalls: number;

beforeEach(() => {
    setScriptData("Lookup.LateTest", lookupData);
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
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

const itemTexts = (editor: LookupEditor) => editor.items.map(x => x.text);

describe("LookupEditor with lateInit", () => {
    it("has its items when it is made, when nobody asks it to initialize late", () => {
        const editor = new LookupEditor({ lookupKey: "LateTest" });
        expect(itemTexts(editor)).toEqual(["One", "Two"]);
        editor.destroy();
    });

    it("loads its lookup asynchronously when its creator asks, and not synchronously before", async () => {
        const editor = new LookupEditor({ lookupKey: "LateTest", lateInit: true }).init();
        expect(editor.items).toEqual([]);
        expect(syncCalls).toBe(0);

        pending.resolve();
        await editor.initAsync();
        expect(itemTexts(editor)).toEqual(["One", "Two"]);
        editor.destroy();
    });

    it("a subclass initializes in its constructor unless it says so itself", () => {
        class MyLookupEditor extends LookupEditor { }
        const editor = new MyLookupEditor({ lookupKey: "LateTest", lateInit: true });
        expect(itemTexts(editor)).toEqual(["One", "Two"]);
        editor.destroy();
    });
});

describe("EntityDialog with lateInit and a lookup editor", () => {
    class LateDialog extends EntityDialog<any, any> {
        static override lateInit = true;
        protected override getIdProperty() { return "ID"; }
        protected override getPropertyItemsDataAsync(): Promise<PropertyItemsData> {
            return Promise.resolve({
                items: [{ name: "Category", editorType: LookupEditor, editorParams: { lookupKey: "LateTest" } }],
                additionalItems: []
            });
        }
    }

    it("waits for the lookup of its editor, so an entity loaded before gets its value with its items", async () => {
        const dialog = new LateDialog({});
        dialog.loadEntityAndOpenDialog({ ID: 1, Category: 2 });
        const ready = dialog.initAsync();

        await new Promise(r => setTimeout(r, 0));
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
