import { afterEach, describe, expect, it, vi } from "vitest";
import { type PropertyItemsData } from "../../base";
import { CommonActionKeys } from "../widgets/toolbar";
import { unmockBSAndJQuery } from "../../test/mocks";
import { EntityDialog } from "./entitydialog";

function mockPropertyItemsData(): PropertyItemsData {
    return { items: [], additionalItems: [] };
}

class GuardedDialog extends EntityDialog<any, any> {
    state = "a";
    getPropertyItemsData() { return mockPropertyItemsData(); }
    protected override getIdProperty() { return "ID"; }
    protected override getUnsavedChangesState() { return this.state; }
    get footer() { return this.footerTools; }
    loadEmpty() { this.loadResponse({ Entity: {} }); return this; }
    reset() { this.resetUnsavedChanges(); }
}

const button = (dialog: GuardedDialog, action: string) =>
    dialog.footer?.querySelector<HTMLElement>(`.tool-button[data-action='${action}']`);
const shown = (el: HTMLElement) => !!el && !el.hidden && el.style.display !== "none";
const panelHidden = (dialog: GuardedDialog) => (dialog.domNode.closest(".s-Panel") as HTMLElement).hidden;

async function open(guard = true) {
    EntityDialog.defaultOptions.buttonPlacement = true;
    EntityDialog.defaultOptions.unsavedChangesGuard = guard ? true : null;
    const dialog = await new GuardedDialog({}).initAsync();
    dialog.loadEmpty();
    dialog.dialogOpen(true);
    return dialog;
}

afterEach(() => {
    EntityDialog.defaultOptions.buttonPlacement = null;
    EntityDialog.defaultOptions.unsavedChangesGuard = null;
    (EntityDialog as any).unsavedChangesGuardHandler = null;
    unmockBSAndJQuery();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("EntityDialog unsaved changes guard", () => {
    it("is off by default: the dialog has no unsaved changes and closes", async () => {
        const dialog = await open(false);
        expect(button(dialog, CommonActionKeys.KeepEditing)).toBeNull();
        expect(button(dialog, CommonActionKeys.DiscardChanges)).toBeNull();
        dialog.state = "b";
        expect(dialog.hasUnsavedChanges()).toBe(false);
        dialog.dialogClose();
        expect(panelHidden(dialog)).toBe(true);
        dialog.destroy();
    });

    it("has its buttons hidden in the footer, between cancel and save, until it is shown", async () => {
        const dialog = await open();
        expect(Array.from(dialog.footer.querySelectorAll<HTMLElement>(":scope > .tool-button")).map(x => x.dataset.action))
            .toEqual([CommonActionKeys.Cancel, CommonActionKeys.KeepEditing, CommonActionKeys.DiscardChanges,
                CommonActionKeys.ApplyChanges, CommonActionKeys.SaveAndClose]);
        expect(shown(button(dialog, CommonActionKeys.Cancel))).toBe(true);
        expect(shown(button(dialog, CommonActionKeys.KeepEditing))).toBe(false);
        expect(shown(button(dialog, CommonActionKeys.DiscardChanges))).toBe(false);
        expect(dialog.hasUnsavedChanges()).toBe(false);
        dialog.dialogClose();
        expect(panelHidden(dialog)).toBe(true);
        dialog.destroy();
    });

    it("keeps a dialog with unsaved changes open, and shows keep editing and discard changes for cancel", async () => {
        const dialog = await open();
        dialog.state = "b";
        expect(dialog.hasUnsavedChanges()).toBe(true);
        dialog.dialogClose();
        expect(panelHidden(dialog)).toBe(false);
        expect(dialog.footer.classList.contains("s-unsaved-changes-guard")).toBe(true);
        expect(dialog.footer.classList.contains("s-nudge")).toBe(true);
        expect(shown(button(dialog, CommonActionKeys.Cancel))).toBe(false);
        expect(shown(button(dialog, CommonActionKeys.KeepEditing))).toBe(true);
        expect(shown(button(dialog, CommonActionKeys.DiscardChanges))).toBe(true);
        const message = dialog.footer.querySelector<HTMLElement>(".s-unsaved-changes-message");
        expect(message.hidden).toBe(false);
        expect(message.getAttribute("role")).toBe("status");
        expect(document.activeElement).toBe(button(dialog, CommonActionKeys.KeepEditing));
        const kept = vi.fn();
        button(dialog, CommonActionKeys.KeepEditing).addEventListener("click", kept);
        button(dialog, CommonActionKeys.KeepEditing).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        expect(kept).toHaveBeenCalledTimes(1);
        // the guard is hidden by Enter, so it is shown again for the rest
        dialog.dialogClose();

        button(dialog, CommonActionKeys.KeepEditing).click();
        expect(dialog.footer.classList.contains("s-unsaved-changes-guard")).toBe(false);
        expect(message.hidden).toBe(true);
        expect(shown(button(dialog, CommonActionKeys.Cancel))).toBe(true);
        expect(shown(button(dialog, CommonActionKeys.DiscardChanges))).toBe(false);
        expect(panelHidden(dialog)).toBe(false);
        dialog.destroy();
    });

    it("closes the dialog with discard changes", async () => {
        const dialog = await open();
        dialog.state = "b";
        button(dialog, CommonActionKeys.Cancel).click();
        expect(panelHidden(dialog)).toBe(false);
        button(dialog, CommonActionKeys.DiscardChanges).click();
        expect(panelHidden(dialog)).toBe(true);
        expect(dialog.hasUnsavedChanges()).toBe(false);
        dialog.destroy();
    });

    it("has no unsaved changes after they are reset, or when what is edited is as it was", async () => {
        const dialog = await open();
        dialog.state = "b";
        dialog.reset();
        expect(dialog.hasUnsavedChanges()).toBe(false);
        dialog.state = "c";
        expect(dialog.hasUnsavedChanges()).toBe(true);
        dialog.state = "b";
        expect(dialog.hasUnsavedChanges()).toBe(false);
        dialog.destroy();
    });

    it("runs an action that leaves the record at once, or with discard changes when there are unsaved ones", async () => {
        const dialog = await open();
        const leave = vi.fn();
        dialog.leaveGuarded(leave);
        expect(leave).toHaveBeenCalledTimes(1);

        dialog.state = "b";
        dialog.leaveGuarded(leave);
        expect(leave).toHaveBeenCalledTimes(1);
        expect(shown(button(dialog, CommonActionKeys.DiscardChanges))).toBe(true);
        button(dialog, CommonActionKeys.DiscardChanges).click();
        expect(leave).toHaveBeenCalledTimes(2);
        expect(panelHidden(dialog)).toBe(false);
        expect(shown(button(dialog, CommonActionKeys.Cancel))).toBe(true);
        dialog.destroy();
    });

    it("is turned on with a handler that can leave a dialog out", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        class OtherDialog extends GuardedDialog { }
        EntityDialog.enableUnsavedChangesGuard(args => { args.cancel = args.dialog instanceof OtherDialog; });
        const guarded = await new GuardedDialog({}).initAsync();
        const other = await new OtherDialog({}).initAsync();
        guarded.loadEmpty();
        other.loadEmpty();
        guarded.state = other.state = "b";
        expect(guarded.hasUnsavedChanges()).toBe(true);
        expect(other.hasUnsavedChanges()).toBe(false);
        expect(button(other, CommonActionKeys.DiscardChanges)).toBeNull();
        guarded.destroy();
        other.destroy();
    });

    it("lets a dialog close with the result of a save, and has no unsaved changes after one", async () => {
        const dialog = await open();
        dialog.state = "b";
        (dialog as any).saveHandler = (_opt: any, callback: any) => callback({});
        (dialog as any).save_submitHandler(() => { }, "apply-changes");
        expect(dialog.hasUnsavedChanges()).toBe(false);
        dialog.reset();
        dialog.state = "c";
        dialog.dialogClose("save-and-close");
        expect(panelHidden(dialog)).toBe(true);
        dialog.destroy();
    });

    it("asks before the page is left with unsaved changes", async () => {
        const dialog = await open();
        const clean = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(clean);
        expect(clean.defaultPrevented).toBe(false);
        dialog.state = "b";
        const dirty = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(dirty);
        expect(dirty.defaultPrevented).toBe(true);
        dialog.destroy();
        const after = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(after);
        expect(after.defaultPrevented).toBe(false);
    });

    it("has unsaved changes while a check of something edited outside the form says so", async () => {
        const dialog = await open();
        let draft = false;
        const check = vi.fn(() => draft);
        dialog.addUnsavedChangesCheck(check);
        dialog.addUnsavedChangesCheck(() => { throw new Error("broken"); });
        expect(dialog.hasUnsavedChanges()).toBe(false);

        draft = true;
        expect(dialog.hasUnsavedChanges()).toBe(true);
        // also when the form can't be edited, and right after a save
        dialog.readOnly = true;
        expect(dialog.hasUnsavedChanges()).toBe(true);
        dialog.readOnly = false;

        // a save closes the dialog only after asking, as the draft is not saved by it
        dialog.dialogClose("save-and-close");
        expect(panelHidden(dialog)).toBe(false);
        expect(shown(button(dialog, CommonActionKeys.DiscardChanges))).toBe(true);
        button(dialog, CommonActionKeys.KeepEditing).click();

        // a delete does
        const leave = vi.fn();
        dialog.leaveGuarded(leave);
        expect(leave).not.toHaveBeenCalled();
        // discarding leaves though the check still says so, and does not ask it while leaving
        check.mockClear();
        button(dialog, CommonActionKeys.DiscardChanges).click();
        expect(leave).toHaveBeenCalledTimes(1);

        dialog.dialogClose();
        expect(panelHidden(dialog)).toBe(false);
        button(dialog, CommonActionKeys.DiscardChanges).click();
        expect(panelHidden(dialog)).toBe(true);
        dialog.destroy();
    });

    it("asks for what is still edited in an editor of the form, e.g. a line of a grid", async () => {
        const dialog = await open();
        let pending = true;
        vi.spyOn((dialog as any).propertyGrid, "hasPendingEdits").mockImplementation(() => pending);
        expect(dialog.hasUnsavedChanges()).toBe(true);
        dialog.dialogClose();
        expect(panelHidden(dialog)).toBe(false);
        expect(shown(button(dialog, CommonActionKeys.DiscardChanges))).toBe(true);
        button(dialog, CommonActionKeys.KeepEditing).click();

        pending = false;
        expect(dialog.hasUnsavedChanges()).toBe(false);
        dialog.dialogClose();
        expect(panelHidden(dialog)).toBe(true);
        dialog.destroy();
    });

    it("does not ask the checks in a dialog without the guard, or one closed by a delete", async () => {
        const plain = await open(false);
        const check = vi.fn(() => true);
        plain.addUnsavedChangesCheck(check);
        expect(plain.hasUnsavedChanges()).toBe(false);
        plain.dialogClose();
        expect(panelHidden(plain)).toBe(true);
        plain.destroy();

        const dialog = await open();
        dialog.addUnsavedChangesCheck(() => true);
        dialog.dialogClose("delete");
        expect(panelHidden(dialog)).toBe(true);
        dialog.destroy();
    });
});
