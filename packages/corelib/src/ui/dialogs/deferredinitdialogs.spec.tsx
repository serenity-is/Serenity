import { afterEach, describe, expect, it, vi } from "vitest";
import { type PropertyItemsData } from "../../base";
import { Widget } from "../widgets/widget";
import { BaseDialog } from "./basedialog";
import { EntityDialog } from "./entitydialog";
import { PropertyDialog } from "./propertydialog";
import { addCustomAttribute } from "../../base";
import { Attributes } from "../../types/attributes";

class TextEditor extends Widget<any> {
    static override[Symbol.typeInfo] = this.registerClass("DeferredInitDialogsTest.TextEditor");
    static override createDefaultElement() { return document.createElement("input"); }
    get value() { return (this.domNode as HTMLInputElement).value; }
    set value(v: string) { (this.domNode as HTMLInputElement).value = v ?? ""; }
}

const items = (): PropertyItemsData => ({ items: [{ name: "Name", editorType: TextEditor }], additionalItems: [] });

function deferred<T>() {
    let resolve: (value: T) => void;
    const promise = new Promise<T>(r => resolve = r);
    return { promise, resolve: (value: T) => resolve(value) };
}

afterEach(() => {
    BaseDialog.onAfterInit.clear();
    document.body.innerHTML = "";
});

describe("EntityDialog deferring its initialization", () => {
    class DeferredDialog extends EntityDialog<any, any> {
        static { addCustomAttribute(this, Attributes.deferInit()); }
        // a field that the base constructor couldn't see, as it is set after it
        readonly extraButtonTitle = "Extra";
        protected override getIdProperty() { return "ID"; }
        protected override getPropertyItemsDataAsync() { return Promise.resolve(items()); }
        protected override getToolbarButtons() {
            return [...super.getToolbarButtons(), { title: this.extraButtonTitle, cssClass: "extra-button", onClick: () => { } }];
        }
    }

    it("has its toolbar when init returns, its overrides see its fields, and its form when initAsync resolves", async () => {
        const afterInit = vi.fn();
        BaseDialog.onAfterInit.subscribe(afterInit);
        const dialog = new DeferredDialog({});
        expect(dialog.domNode.querySelector(".extra-button")).toBeNull();

        dialog.init();
        expect(dialog.domNode.querySelector(".extra-button")?.textContent).toContain("Extra");
        expect(afterInit).not.toHaveBeenCalled();

        await dialog.initAsync();
        expect((dialog as any).propertyGrid).toBeTruthy();
        expect(afterInit).toHaveBeenCalledTimes(1);
        dialog.destroy();
    });
});

describe("EntityDialog deferring its initialization, waiting for its form", () => {
    let pending: ReturnType<typeof deferred<PropertyItemsData>>;
    const steps: string[] = [];

    class AsyncDialog extends EntityDialog<any, any> {
        static { addCustomAttribute(this, Attributes.deferInit()); }
        protected override getIdProperty() { return "ID"; }
        protected override getPropertyItemsData(): PropertyItemsData { throw new Error("the sync loader is not used"); }
        protected override getPropertyItemsDataAsync() { return pending.promise; }
        protected override async afterInit() {
            await Promise.resolve();
            steps.push("afterInit");
        }
    }

    it("loads its form asynchronously, and raises onAfterInit after its async afterInit", async () => {
        pending = deferred();
        steps.length = 0;
        BaseDialog.onAfterInit.subscribe(() => steps.push("onAfterInit"));
        const dialog = new AsyncDialog({});
        const ready = dialog.initAsync();
        expect((dialog as any).propertyGrid).toBeUndefined();

        pending.resolve(items());
        expect(await ready).toBe(dialog);
        expect((dialog as any).propertyGrid).toBeTruthy();
        expect(steps).toEqual(["afterInit", "onAfterInit"]);
        dialog.destroy();
    });

    it("loads an entity and opens once its form is there, when asked before", async () => {
        pending = deferred();
        const dialog = new AsyncDialog({});
        dialog.loadEntityAndOpenDialog({ ID: 5, Name: "b" });
        expect(dialog.entityId).toBeUndefined();
        expect((dialog as any).dialog).toBeUndefined();

        pending.resolve(items());
        await dialog.initAsync();
        await vi.waitFor(() => expect(dialog.entityId).toBe(5));
        expect((dialog.domNode.querySelector("input") as HTMLInputElement).value).toBe("b");
        // opened once it was loaded, as it was asked
        await vi.waitFor(() => expect((dialog as any).dialog).toBeTruthy());
        dialog.dialogClose();
        dialog.destroy();
    });

    it("calls the callbacks of load once the entity is loaded, when asked before", async () => {
        for (const [entity, id] of [[{ ID: 5, Name: "b" }, 5], [null, undefined]] as const) {
            pending = deferred();
            const dialog = new AsyncDialog({});
            const done = vi.fn(() => expect(dialog.entity).toEqual(entity ?? {}));
            dialog.load(entity, done);
            expect(done).not.toHaveBeenCalled();

            pending.resolve(items());
            await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
            expect(done.mock.results[0].type).toBe("return");
            expect(dialog.entityId).toBe(id);

            // at once, as before, when the dialog is initialized
            const again = vi.fn();
            dialog.load({ ID: 6 }, again);
            expect(again).toHaveBeenCalledTimes(1);
            dialog.destroy();
        }
    });

    it("calls the callback of loadByIdAndOpenDialog once the entity is loaded and the dialog is open", async () => {
        class ServiceDialog extends AsyncDialog {
            protected override loadByIdHandler(options: any): any {
                options.onSuccess({ Entity: { ID: 7, Name: "c" } });
                return Promise.resolve();
            }
        }
        pending = deferred();
        const dialog = new ServiceDialog({});
        const callback = vi.fn(() => [dialog.entityId, !!(dialog as any).dialog]);
        dialog.loadByIdAndOpenDialog(7, false, callback);
        expect(callback).not.toHaveBeenCalled();

        pending.resolve(items());
        await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
        expect(callback.mock.results[0].value).toEqual([7, true]);
        dialog.dialogClose();
        dialog.destroy();
    });

    it("doesn't call the callback of load when it is destroyed before it is initialized", async () => {
        pending = deferred();
        const dialog = new AsyncDialog({});
        const done = vi.fn();
        dialog.load({ ID: 5 }, done);
        dialog.destroy();
        pending.resolve(items());
        await dialog.initAsync().then(null, () => { });
        await Promise.resolve();
        expect(done).not.toHaveBeenCalled();
    });
});

describe("EntityDialog deferring its initialization made read-only before it is initialized", () => {
    it("doesn't update its interface until it is, and is read-only once its entity is loaded", async () => {
        const pending = deferred<PropertyItemsData>();
        const updates: boolean[] = [];
        class ReadOnlyDialog extends EntityDialog<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getIdProperty() { return "ID"; }
            protected override getPropertyItemsDataAsync() { return pending.promise; }
            protected override updateInterface() {
                // an override that reads its form, which a dialog that defers its initialization doesn't have before it is initialized
                updates.push(!!(this as any).propertyGrid);
                super.updateInterface();
            }
        }
        const dialog = new ReadOnlyDialog({}).init();
        dialog.readOnly = true;
        expect(updates).toEqual([]);

        dialog.loadEntityAndOpenDialog({ ID: 1, Name: "a" });
        pending.resolve(items());
        await dialog.initAsync();
        await vi.waitFor(() => expect(dialog.entityId).toBe(1));
        expect(updates.length).toBeGreaterThan(0);
        expect(updates.every(x => x)).toBe(true);
        expect((dialog.domNode.querySelector("input") as HTMLInputElement).readOnly).toBe(true);
        dialog.dialogClose();
        dialog.destroy();
    });
});

describe("PropertyDialog deferring its initialization", () => {
    it("loads its form asynchronously", async () => {
        const pending = deferred<PropertyItemsData>();
        class AsyncPropertyDialog extends PropertyDialog<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPropertyItemsDataAsync() { return pending.promise; }
        }
        const dialog = new AsyncPropertyDialog({});
        const ready = dialog.initAsync();
        pending.resolve(items());
        await ready;
        expect((dialog as any).propertyGrid).toBeTruthy();
        dialog.destroy();
    });
});

describe("Dialogs destroyed while they load their form", () => {
    const create = (type: typeof EntityDialog | typeof PropertyDialog, defer: boolean, loading: Promise<PropertyItemsData>, steps: string[]) => {
        class LateItemsDialog extends (type as typeof PropertyDialog)<any, any> {
            static { defer && addCustomAttribute(this, Attributes.deferInit()); }
            protected override useAsync() { return !defer; }
            protected override getPropertyItemsDataAsync() { return loading; }
            protected override propertyItemsReady(itemsData: PropertyItemsData) {
                steps.push("propertyItemsReady");
                return super.propertyItemsReady(itemsData);
            }
            protected override afterInit() { steps.push("afterInit"); }
        }
        return new LateItemsDialog({});
    };

    it.each([
        ["an EntityDialog that defers its initialization", EntityDialog, true],
        ["a PropertyDialog that defers its initialization", PropertyDialog, true],
        ["an EntityDialog with useAsync", EntityDialog, false],
        ["a PropertyDialog with useAsync", PropertyDialog, false]
    ])("%s doesn't go on when its property items arrive after that", async (_, type, defer) => {
        const pending = deferred<PropertyItemsData>();
        const steps: string[] = [];
        const errorSpy = vi.spyOn(console, "error");
        try {
            const dialog = create(type, defer, pending.promise, steps);
            const initDone = dialog.initAsync();
            dialog.destroy();
            pending.resolve(items());
            await initDone;
            await pending.promise;

            expect(steps).toEqual([]);
            expect(errorSpy).not.toHaveBeenCalled();
        }
        finally {
            errorSpy.mockRestore();
        }
    });
});

describe("Dialogs deferring their initialization, with sync-only item overrides", () => {
    it("an EntityDialog uses an override of only the sync getPropertyItemsData", async () => {
        class SyncItemsDialog extends EntityDialog<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPropertyItemsData() { return items(); }
        }
        const dialog = await new SyncItemsDialog({}).initAsync();
        expect((dialog as any).propertyGrid).toBeTruthy();
        expect(dialog.domNode.querySelector("[name=Name]")).toBeTruthy();
        dialog.destroy();
    });

    it("a PropertyDialog uses an override of getPropertyItems when there is no form script", async () => {
        class LocalItemsDialog extends PropertyDialog<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPropertyItems() { return items().items; }
        }
        const dialog = await new LocalItemsDialog({}).initAsync();
        expect(dialog.domNode.querySelector("[name=Name]")).toBeTruthy();
        dialog.destroy();
    });
});

describe("useAsync", () => {
    it("an override of the deprecated method still works", async () => {
        const pending = deferred<PropertyItemsData>();
        class OverrideDialog extends EntityDialog<any, any> {
            protected override useAsync() { return true; }
            protected override getPropertyItemsData(): PropertyItemsData { throw new Error("not used"); }
            protected override getPropertyItemsDataAsync() { return pending.promise; }
        }
        const dialog = new OverrideDialog({});
        pending.resolve(items());
        await vi.waitFor(() => expect((dialog as any).propertyGrid).toBeTruthy());
        dialog.destroy();
    });
});
