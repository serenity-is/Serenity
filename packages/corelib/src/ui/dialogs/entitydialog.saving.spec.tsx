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

    describe("that is closed meanwhile", () => {
        class ClosingDialog extends SavingDialog {
            public override dialogClose(): void { EntityDialog.prototype.dialogClose.call(this); }
        }
        const closing = async (type = ClosingDialog) => {
            const dialog = await new type({}).initAsync();
            dialog.load({ ID: 5 }, () => { });
            dialog.dialogOpen();
            await wait(20);
            return dialog;
        };
        const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

        it("waits for the answers of its own requests, and for an async save handler", async () => {
            const dialog = await closing();
            (dialog as any).doDelete(() => { });
            dialog.dialogClose();
            await wait(20);
            expect(dialog.domNode).toBeTruthy();
            await end(0, {});
            await wait(20);
            expect(dialog.domNode).toBeFalsy();

            let answer: () => void;
            class OwnSave extends ClosingDialog {
                protected override saveHandler(): any { return new Promise<any>(r => answer = () => r({})); }
            }
            const own = await closing(OwnSave);
            (own as any).save_submitHandler(null, "save-and-close");
            own.dialogClose();
            await wait(20);
            expect(own.domNode).toBeTruthy();
            answer();
            await wait(20);
            expect(own.domNode).toBeFalsy();
        });

        it("waits for the own handlers of an application, but not forever", async () => {
            const answers: (() => void)[] = [];
            class OwnHandlers extends ClosingDialog {
                private never(): any { return new Promise<any>(r => answers.push(() => r({}))); }
                protected override deleteHandler() { return this.never(); }
                protected override undeleteHandler() { return this.never(); }
                protected override saveHandler() { return this.never(); }
            }
            for (const start of ["doDelete", "undelete", "save_submitHandler"]) {
                for (const answered of [true, false]) {
                    const dialog = await closing(OwnHandlers);
                    (dialog as any)[start](() => { }, "save-and-close");
                    vi.useFakeTimers();
                    try {
                        dialog.dialogClose();
                        await vi.advanceTimersByTimeAsync(30000);
                        expect(dialog.domNode).toBeTruthy();
                        if (answered)
                            answers.pop()();
                        await vi.advanceTimersByTimeAsync(answered ? 100 : 31000);
                        expect(dialog.domNode).toBeFalsy();
                    }
                    finally {
                        vi.useRealTimers();
                    }
                }
            }
        });

        it("keeps its window when its options say so", async () => {
            class Kept extends ClosingDialog {
                protected override getDialogOptions() { return { ...super.getDialogOptions(), autoDispose: false }; }
                protected override onDialogClose() { }
            }
            for (const [type, kept] of [[Kept, true], [ClosingDialog, false]] as const) {
                const dialog = await closing(type as any);
                const dispose = vi.spyOn(dialog["dialog"], "dispose");
                dialog.dialogClose();
                await wait(20);
                expect(dispose.mock.calls.length > 0).toBe(!kept);
                dialog.destroy();
            }
        });
    });

    it("calls fail once when the form of a dialog can't be loaded", async () => {
        const dialog = await create();
        const error = new Error("no form");
        vi.spyOn(dialog, "initAsync").mockRejectedValue(error);
        vi.spyOn(dialog as any, "loadById").mockImplementation(((_id: any, _done: any, fail: any) => { fail?.(error); return Promise.resolve(null); }) as any);
        const fail = vi.fn();
        await dialog.load(5, () => { }, fail);
        await flush();
        expect(fail).toHaveBeenCalledExactlyOnceWith(error);

        vi.mocked((dialog as any).loadById).mockImplementation(() => Promise.resolve(null));
        await dialog.load(5, () => { }, fail);
        await flush();
        expect(fail).toHaveBeenCalledTimes(2);

        dialog.loadByIdAndOpenDialog(5, false, () => { }, fail);
        await flush();
        expect(fail).toHaveBeenCalledTimes(3);
        vi.restoreAllMocks();
        dialog.destroy();
    });

    it("has no method of its own for updating its buttons, whose name a subclass may use", async () => {
        class Own extends SavingDialog { updateToolbar = vi.fn(); }
        const dialog = await new Own({}).initAsync();
        dialog.navigationSource = { subscribeRecordsChanged: () => () => { } } as any;
        expect(dialog.updateToolbar).not.toHaveBeenCalled();
        expect("updateToolbar" in EntityDialog.prototype).toBe(false);
        dialog.destroy();
    });
});
