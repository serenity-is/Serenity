import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntityDialog } from "./entitydialog";

class SavingDialog extends EntityDialog<any, any> {
    static override[Symbol.typeInfo] = this.registerClass("Test.SavingDialog");
    protected override getPropertyItemsData(): any { return { items: [], additionalItems: [] }; }
    protected override getService() { return "Test/Saving"; }
    protected override getIdProperty() { return "ID"; }
    protected override validateForm() { return true; }
    protected override commitEdits() { return Promise.resolve(true) as any; }
    protected override showSaveSuccessMessage(): void { }
    public override dialogClose(): void { }
    public override loadById(): any { }
    button(name: "saveAndClose" | "applyChanges"): HTMLElement { return (this as any)[name + "Button"].getNode(); }
}

describe("the save buttons of an entity dialog while it saves", () => {
    let calls: { resolve: (x: any) => void }[];
    let orgFetch: typeof window.fetch;
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));
    const end = async (index: number, body: any, status = 200) => {
        calls[index].resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
        for (let i = 0; i < 5; i++)
            await flush();
    };
    const create = async () => {
        const dialog = await new SavingDialog({}).initAsync();
        dialog.load({ ID: 5 }, () => { });
        return dialog;
    };

    beforeEach(() => {
        calls = [];
        orgFetch = window.fetch;
        window.fetch = vi.fn(() => new Promise<Response>(resolve => calls.push({ resolve }))) as any;
    });

    afterEach(() => {
        window.fetch = orgFetch;
        EntityDialog.defaultOptions.saveSplitButton = null;
    });

    it("has the one that was clicked busy until the save ends, and does not save again meanwhile", async () => {
        const dialog = await create();
        const save = dialog.button("saveAndClose"), apply = dialog.button("applyChanges");
        apply.click();
        await flush();
        expect(calls.length).toBe(1);
        expect(apply.getAttribute("aria-busy")).toBe("true");
        expect(save.hasAttribute("aria-busy")).toBe(false);

        apply.click();
        save.click();
        await flush();
        expect(calls.length).toBe(1);

        await end(0, { EntityId: 5 });
        expect(apply.hasAttribute("aria-busy")).toBe(false);
        save.click();
        await flush();
        expect(calls.length).toBe(2);
        expect(save.getAttribute("aria-busy")).toBe("true");
        await end(1, { EntityId: 5 });
        expect(save.hasAttribute("aria-busy")).toBe(false);
        dialog.destroy();
    });

    it("has the split button busy for an item of its menu", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        const dialog = await create();
        dialog.button("applyChanges").click();
        await flush();
        expect(dialog.button("saveAndClose").getAttribute("aria-busy")).toBe("true");
        expect(dialog.button("applyChanges").hasAttribute("aria-busy")).toBe(false);
        await end(0, { EntityId: 5 });
        expect(dialog.button("saveAndClose").hasAttribute("aria-busy")).toBe(false);
        dialog.destroy();
    });

    it("rejects as before, and is not busy any more, when the save fails", async () => {
        const dialog = await create();
        const failed = vi.fn();
        (dialog as any).saveHandler({ service: "Test/Saving/Update", request: {}, onError: () => true }, null, "save-and-close").then(null, failed);
        expect(dialog.button("saveAndClose").getAttribute("aria-busy")).toBe("true");
        await end(0, { Error: { Code: "Test", Message: "no" } });
        expect(failed).toHaveBeenCalledTimes(1);
        expect(failed.mock.calls[0][0].origin).toBe("serviceCall");
        expect(dialog.button("saveAndClose").hasAttribute("aria-busy")).toBe(false);
        dialog.destroy();
    });
});
