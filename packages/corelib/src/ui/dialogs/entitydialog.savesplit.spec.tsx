import { afterEach, describe, expect, it, vi } from "vitest";
import { EntityDialogTexts, type PropertyItemsData } from "../../base";
import { CommonActionKeys } from "../widgets/toolbar";
import { EntityDialog } from "./entitydialog";

function mockPropertyItemsData(): PropertyItemsData {
    return { items: [], additionalItems: [] };
}

class SplitDialog extends EntityDialog<any, any> {
    getPropertyItemsData() { return mockPropertyItemsData(); }
    protected override getIdProperty() { return "ID"; }
    get tb() { return this.toolbar; }
    get items() {
        return Array.from(this.toolbar.domNode.querySelectorAll<HTMLElement>(".save-and-close-button .tool-item"))
            .filter(x => !x.hidden).map(x => x.dataset.action);
    }
}

afterEach(() => {
    EntityDialog.defaultOptions.saveSplitButton = null;
    vi.restoreAllMocks();
});

describe("EntityDialog save split button", () => {
    it("has separate save and apply changes buttons by default", async () => {
        const dialog = await new SplitDialog({}).initAsync();
        expect(dialog.tb.domNode.querySelector(".save-and-close-button").classList.contains("split-tool-button")).toBe(false);
        expect(dialog.tb.domNode.querySelector("div.tool-button.apply-changes-button")).not.toBeNull();
        expect(dialog.tb.domNode.querySelector(".save-and-new-button")).toBeNull();
        dialog.destroy();
    });

    it("combines them into a split button when the default is on, with save and new for a new record", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        const dialog = await new SplitDialog({}).initAsync();
        dialog.load({}, () => { });
        const save = dialog.tb.domNode.querySelector<HTMLElement>(".save-and-close-button");
        expect(save.classList.contains("split-tool-button")).toBe(true);
        expect(dialog.tb.domNode.querySelector("div.tool-button.apply-changes-button")).toBeNull();
        expect(dialog.items).toEqual([CommonActionKeys.ApplyChanges, CommonActionKeys.SaveAndNew]);

        const apply = dialog["applyChangesButton"].getNode();
        expect(apply.classList.contains("tool-item")).toBe(true);
        expect(apply.textContent).toBe(EntityDialogTexts.ApplyChangesButton);
        expect(apply.querySelector("i")).toBeNull();
        expect(dialog["saveAndNewButton"].getNode().textContent).toBe(EntityDialogTexts.SaveAndNewButton);
        // the other buttons are as they were
        expect(dialog.tb.domNode.querySelector("div.tool-button.delete-button")).not.toBeNull();
        dialog.destroy();
    });

    it("has no save and new for an existing record, or when the dialog tells so", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        const dialog = await new SplitDialog({}).initAsync();
        dialog.load({ ID: 5 }, () => { });
        expect(dialog.items).toEqual([CommonActionKeys.ApplyChanges]);
        dialog.destroy();

        class NoNewDialog extends SplitDialog {
            protected override canSaveAndNew() { return false; }
        }
        const noNew = await new NoNewDialog({}).initAsync();
        noNew.load({}, () => { });
        expect(noNew.items).toEqual([CommonActionKeys.ApplyChanges]);
        // with apply changes hidden as well, the save button has no arrow to show
        noNew.tb.setActionHidden(CommonActionKeys.ApplyChanges, true);
        expect(noNew.tb.domNode.querySelector(".save-and-close-button").classList.contains("no-items")).toBe(true);
        noNew.destroy();
    });

    it("a dialog can opt out of the default", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        class PlainDialog extends SplitDialog {
            protected override useSaveSplitButton() { return false; }
        }
        const dialog = await new PlainDialog({}).initAsync();
        expect(dialog.tb.domNode.querySelector("div.tool-button.apply-changes-button")).not.toBeNull();
        dialog.destroy();
    });

    it("save and new saves, then loads a new record with what the dialog was opened with", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        const dialog = await new SplitDialog({}).initAsync();
        dialog.load({ OrderID: 7 }, () => { });
        // what is edited after it is opened is not carried over
        dialog["entity"].Name = "edited";
        vi.spyOn(dialog as any, "commitEdits").mockResolvedValue(true);
        const saveSpy = vi.spyOn(dialog as any, "save").mockImplementation((cb: any) => { cb({ EntityId: 9 }); return Promise.resolve({}); });
        const loadSpy = vi.spyOn(dialog as any, "loadResponse");

        dialog["saveAndNewButton"].getNode().click();
        await vi.waitFor(() => expect(saveSpy).toHaveBeenCalled());
        expect(saveSpy.mock.calls[0][1]).toBe("save-and-new");
        expect(loadSpy).toHaveBeenCalledWith({ Entity: { OrderID: 7 } });
        expect(dialog["isNew"]()).toBe(true);
        expect(dialog["entity"]).toEqual({ OrderID: 7 });
        // and the next one starts the same way
        expect(dialog["getSaveAndNewEntity"]()).toEqual({ OrderID: 7 });
        dialog.destroy();
    });

    it("does not carry the values of a cloned record over to the next new record", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        const dialog = await new SplitDialog({}).initAsync();
        (dialog as any).loadingClone = true;
        dialog.loadEntityAndOpenDialog({ Name: "copy" }, true);
        expect(dialog["entity"]).toEqual({ Name: "copy" });
        expect(dialog["getSaveAndNewEntity"]()).toEqual({});
        dialog.destroy();
    });
});
