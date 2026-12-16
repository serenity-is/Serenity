import { afterEach, describe, expect, it, vi } from "vitest";
import { type PropertyItemsData } from "../../base";
import { CommonActionKeys, type ToolButton } from "../widgets/toolbar";
import { EntityDialog } from "./entitydialog";

function mockPropertyItemsData(): PropertyItemsData {
    return { items: [], additionalItems: [] };
}

class ButtonsDialog extends EntityDialog<any, any> {
    getPropertyItemsData() { return mockPropertyItemsData(); }
    protected override getIdProperty() { return "ID"; }
    get tb() { return this.toolbar; }
    get footer() { return this.footerTools; }
}

const byAction = (buttons: ToolButton[], action: string) => buttons.find(x => x.action === action);

afterEach(() => {
    EntityDialog.defaultOptions.entityToolbarButtons = null;
    EntityDialog.defaultOptions.saveSplitButton = null;
    EntityDialog.defaultOptions.buttonPlacement = null;
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("EntityDialog.defaultOptions.entityToolbarButtons", () => {
    it("is called with the standard buttons and the dialog, and can change them in place", async () => {
        const hook = vi.fn((buttons: ToolButton[], _dialog: EntityDialog<any, any>) => {
            byAction(buttons, CommonActionKeys.ApplyChanges).title = "Apply Changes";
            byAction(buttons, CommonActionKeys.Delete).hint = "Delete this record";
        });
        EntityDialog.defaultOptions.entityToolbarButtons = hook;
        const dialog = await new ButtonsDialog({}).initAsync();
        expect(hook).toHaveBeenCalledTimes(1);
        expect(hook.mock.calls[0][1]).toBe(dialog);
        expect(hook.mock.calls[0][0].map(x => x.action)).toContain(CommonActionKeys.SaveAndClose);

        const apply = dialog.tb.domNode.querySelector<HTMLElement>("div.tool-button.apply-changes-button");
        expect(apply.textContent.trim()).toBe("Apply Changes");
        expect(dialog.tb.domNode.querySelector<HTMLElement>("div.tool-button.delete-button").title).toBe("Delete this record");
        dialog.destroy();
    });

    it("can return other buttons, e.g. without one of them or with one more", async () => {
        const onClick = vi.fn();
        EntityDialog.defaultOptions.entityToolbarButtons = buttons => [
            ...buttons.filter(x => x.action !== CommonActionKeys.Delete),
            { title: "Archive", action: "archive", cssClass: "archive-button", onClick }
        ];
        const dialog = await new ButtonsDialog({}).initAsync();
        expect(dialog.tb.domNode.querySelector(".delete-button")).toBeNull();
        dialog.tb.domNode.querySelector<HTMLElement>(".archive-button").click();
        expect(onClick).toHaveBeenCalled();
        dialog.destroy();
    });

    it("gives the item of the split button the title it gives the apply changes button", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        EntityDialog.defaultOptions.entityToolbarButtons = buttons => {
            byAction(buttons, CommonActionKeys.ApplyChanges).title = "Apply Changes";
        };
        const dialog = await new ButtonsDialog({}).initAsync();
        dialog.load({ ID: 5 }, () => { });
        expect(dialog["applyChangesButton"].getNode().textContent).toBe("Apply Changes");
        dialog.destroy();
    });

    it("leaves no apply changes item in the split button when it removes that button", async () => {
        EntityDialog.defaultOptions.saveSplitButton = true;
        EntityDialog.defaultOptions.entityToolbarButtons = buttons => buttons.filter(x => x.action !== CommonActionKeys.ApplyChanges);
        const dialog = await new ButtonsDialog({}).initAsync();
        dialog.load({ ID: 5 }, () => { });
        expect(dialog.tb.domNode.querySelector(".apply-changes-button")).toBeNull();
        expect(dialog.tb.domNode.querySelector(".save-and-close-button").classList.contains("split-tool-button")).toBe(false);
        dialog.destroy();
    });

    it("runs before the buttons are placed, so the placement still decides where they are", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        EntityDialog.defaultOptions.entityToolbarButtons = buttons => {
            const del = byAction(buttons, CommonActionKeys.Delete);
            del.title = "Remove";
            del.inActionsMenu = false;
        };
        const dialog = await new ButtonsDialog({}).initAsync();
        expect(dialog.footer.querySelector(".save-and-close-button")).not.toBeNull();
        const del = dialog.tb.domNode.querySelector<HTMLElement>(".actions-menu-button .tool-item.delete-button");
        expect(del.textContent.trim()).toBe("Remove");
        dialog.destroy();
    });
});
