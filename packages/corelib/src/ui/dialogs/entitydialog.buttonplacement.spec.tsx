import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addLocalText, type PropertyItemsData } from "../../base";
import { CommonActionKeys } from "../widgets/toolbar";
import { unmockBSAndJQuery } from "../../test/mocks";
import { EntityDialog } from "./entitydialog";

function mockBS5Plus() {
    const modal = vi.fn(function (div: HTMLElement, opt: any) {
        return (div as any).modalInstance = { opt, dispose: vi.fn(), show: vi.fn(), hide: vi.fn() };
    }) as any;
    modal.VERSION = "5.3.2";
    modal.getInstance = (el: HTMLElement) => (el as any).modalInstance;
    (window as any)["bootstrap"] = { Modal: modal };
}

function mockPropertyItemsData(): PropertyItemsData {
    return { items: [], additionalItems: [] };
}

class PlacedDialog extends EntityDialog<any, any> {
    getPropertyItemsData() { return mockPropertyItemsData(); }
    protected override getIdProperty() { return "ID"; }
    get tb() { return this.toolbar; }
    get footer() { return this.footerTools; }
}

const actions = (el: Element, selector = ":scope > .tool-button") =>
    Array.from(el?.querySelectorAll<HTMLElement>(selector) ?? []).map(x => x.dataset.action);

afterEach(() => {
    EntityDialog.defaultOptions.saveSplitButton = null;
    EntityDialog.defaultOptions.buttonPlacement = null;
    unmockBSAndJQuery();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("EntityDialog button placement", () => {
    it("has all its buttons in the toolbar above the form by default", async () => {
        const dialog = await new PlacedDialog({}).initAsync();
        expect(dialog.footer).toBeUndefined();
        expect(dialog.tb.domNode.querySelector(".cancel-button")).toBeNull();
        expect(dialog.tb.domNode.querySelector("div.tool-button.delete-button")).not.toBeNull();
        dialog.dialogOpen(true);
        expect(dialog.tb.domNode.parentElement).toBe(dialog.domNode);
        dialog.destroy();
    });

    it("has no cancel button in a static panel, which can't be closed", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const isStatic = vi.spyOn(PlacedDialog.prototype as any, "isStaticPanel").mockReturnValue(true);
        const dialog = await new PlacedDialog({}).initAsync();
        expect(isStatic).toHaveBeenCalled();
        expect(actions(dialog.footer)).toEqual([CommonActionKeys.ApplyChanges, CommonActionKeys.SaveAndClose]);
        dialog.destroy();
    });

    it("puts cancel and save in the footer, the toolbar in the title bar, and delete in the actions menu of a panel", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new PlacedDialog({}).initAsync();
        expect(actions(dialog.footer)).toEqual([CommonActionKeys.Cancel, CommonActionKeys.ApplyChanges, CommonActionKeys.SaveAndClose]);
        expect(dialog.footer.querySelector(".save-and-close-button").classList.contains("btn-primary")).toBe(true);
        expect(dialog.tb.domNode.querySelector("div.tool-button.delete-button")).toBeNull();
        expect(dialog.tb.domNode.querySelector(".actions-menu-button .tool-item.delete-button.text-danger")).not.toBeNull();

        dialog.dialogOpen(true);
        const panel = dialog.domNode.closest(".s-Panel");
        expect(panel.classList.contains("s-has-footer-tools")).toBe(true);
        expect(panel.classList.contains("s-has-header-toolbar")).toBe(true);
        expect(dialog.footer.parentElement.classList.contains("panel-footer")).toBe(true);
        const titlebar = panel.querySelector(".panel-titlebar");
        expect(dialog.tb.domNode.parentElement).toBe(titlebar);
        expect(dialog.tb.domNode.previousElementSibling.classList.contains("panel-titlebar-text")).toBe(true);
        dialog.destroy();
    });

    it("has the apply changes button first in the toolbar, as an icon with a tooltip, when the option tells so", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        EntityDialog.defaultOptions.applyChangesPlacement = "toolbar";
        try {
            const dialog = await new PlacedDialog({}).initAsync();
            expect(actions(dialog.footer)).toEqual([CommonActionKeys.Cancel, CommonActionKeys.SaveAndClose]);
            const apply = dialog.tb.domNode.querySelector<HTMLElement>(".tool-button");
            expect(apply.dataset.action).toBe(CommonActionKeys.ApplyChanges);
            expect(apply.textContent.trim()).toBe("");
            expect(apply.querySelector("i")).not.toBeNull();
            expect(apply.outerHTML).toContain("title=");
            expect(dialog.tb.domNode.querySelector(".tool-item.apply-changes-button")).toBeNull();
            dialog.destroy();
        }
        finally {
            EntityDialog.defaultOptions.applyChangesPlacement = null;
        }
    });

    it("has the apply changes button as a button of its own beside a split save button, which has the other ways of saving", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        EntityDialog.defaultOptions.saveSplitButton = true;
        try {
            for (const placement of ["hint", "toolbar"] as const) {
                EntityDialog.defaultOptions.applyChangesPlacement = placement;
                const dialog = await new PlacedDialog({}).initAsync();
                dialog.load({}, () => { });
                const apply = (dialog as any).applyChangesButton.getNode() as HTMLElement;
                expect(apply.classList.contains("tool-button")).toBe(true);
                expect(dialog.footer.contains(apply)).toBe(placement === "hint");
                const save = dialog.footer.querySelector(".save-and-close-button.split-tool-button");
                expect(Array.from(save.querySelectorAll<HTMLElement>(".tool-item")).map(x => x.dataset.action))
                    .toEqual([CommonActionKeys.SaveAndNew, CommonActionKeys.SaveAndNext]);
                expect(save.classList.contains("no-items")).toBe(false);
                // a record with none after it has no other way of saving, so the save button has no arrow
                dialog.load({ ID: 5 }, () => { });
                expect(save.classList.contains("no-items")).toBe(true);
                dialog.destroy();
            }
        }
        finally {
            EntityDialog.defaultOptions.applyChangesPlacement = null;
        }
    });

    it("does not save with the second click of a double click on the edit button", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        class ViewDialog extends PlacedDialog {
            saves = 0;
            protected override useViewMode() { return true; }
            override save(): any { this.saves++; return false; }
        }
        EntityDialog.defaultOptions.applyChangesPlacement = "toolbar";
        const now = vi.spyOn(performance, "now").mockReturnValue(10000);
        try {
            const dialog = await new ViewDialog({}).initAsync();
            dialog.load({ ID: 5 }, () => { });
            const click = async (action: string) => {
                dialog.tb.domNode.querySelector<HTMLElement>(`.tool-button[data-action='${action}']`).click();
                await new Promise(resolve => setTimeout(resolve, 0));
            };
            await click(CommonActionKeys.Edit);
            now.mockReturnValue(10200);
            await click(CommonActionKeys.ApplyChanges);
            expect(dialog.saves).toBe(0);
            now.mockReturnValue(10600);
            await click(CommonActionKeys.ApplyChanges);
            expect(dialog.saves).toBe(1);
            dialog.destroy();
        }
        finally {
            EntityDialog.defaultOptions.applyChangesPlacement = null;
            now.mockRestore();
        }
    });

    it("has duplicate in the actions menu before delete, when the dialog shows it", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new PlacedDialog({}).initAsync();
        dialog.dialogOpen(true);
        const item = (cls: string) => dialog.tb.domNode.querySelector<HTMLElement>(`.actions-menu-button .tool-item.${cls}`);
        const isHidden = (el: HTMLElement) => el.hidden || el.parentElement.hidden;

        // what loading a record does, which applies the visible of the buttons
        dialog["updateInterface"]();
        expect(dialog.tb.domNode.querySelector("div.tool-button.clone-button")).toBeNull();
        expect(isHidden(item("clone-button"))).toBe(true);
        expect(item("clone-button").compareDocumentPosition(item("delete-button")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        dialog.tb.setActionHidden(CommonActionKeys.Clone, false);
        expect(isHidden(item("clone-button"))).toBe(false);
        // dialogs also show it by the button itself
        expect(dialog["cloneButton"].getNode()).toBe(item("clone-button"));
        dialog.destroy();
    });

    it("has duplicate in the title bar when the dialog says so, or without the placement", async () => {
        class DuplicateDialog extends PlacedDialog {
            protected override getToolbarButtons() {
                const buttons = super.getToolbarButtons();
                buttons.find(x => x.action === CommonActionKeys.Clone).inActionsMenu = false;
                return buttons;
            }
        }

        const classic = await new PlacedDialog({}).initAsync();
        expect(classic.tb.domNode.querySelector("div.tool-button.clone-button")).not.toBeNull();
        classic.destroy();

        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new DuplicateDialog({}).initAsync();
        expect(dialog.tb.domNode.querySelector("div.tool-button.clone-button")).not.toBeNull();
        expect(dialog.tb.domNode.querySelector(".actions-menu-button .clone-button")).toBeNull();
        dialog.destroy();
    });

    it("places them in the header and footer of a modal as well", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        EntityDialog.defaultOptions.saveSplitButton = true;
        mockBS5Plus();
        const dialog = await new PlacedDialog({}).initAsync();
        dialog.dialogOpen(false);
        const content = dialog.domNode.closest(".modal-content");
        expect(dialog.footer.parentElement).toBe(content.querySelector(".modal-footer"));
        expect(dialog.tb.domNode.parentElement).toBe(content.querySelector(".modal-header"));
        expect(actions(dialog.footer)).toEqual([CommonActionKeys.Cancel, CommonActionKeys.ApplyChanges, CommonActionKeys.SaveAndClose]);
        expect(dialog.footer.querySelector(".save-and-close-button.split-tool-button.btn-primary")).not.toBeNull();
        dialog.destroy();
    });

    it("closes the dialog with cancel, and still updates the buttons in the footer", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new PlacedDialog({}).initAsync();
        dialog.dialogOpen(true);
        const save = dialog.footer.querySelector<HTMLElement>(".save-and-close-button");
        dialog.tb.setActionDisabled(CommonActionKeys.SaveAndClose, true);
        expect(save.classList.contains("disabled")).toBe(true);
        const close = vi.spyOn(dialog, "dialogClose").mockImplementation(() => { });
        dialog.footer.querySelector<HTMLElement>(".cancel-button").click();
        expect(close).toHaveBeenCalledWith("cancel");
        dialog.destroy();
    });
});

describe("EntityDialog toolbar in a narrow title bar", () => {
    class StayingDialog extends PlacedDialog {
        protected override getToolbarButtons() {
            return [...super.getToolbarButtons(),
                { title: "Ship", action: "ship", inActionsMenu: false as const },
                { title: "Invoice", action: "invoice" }];
        }
    }

    const inToolbar = (dialog: PlacedDialog, action: string) =>
        dialog.tb.domNode.querySelector<HTMLElement>(`div.tool-button[data-action='${action}']`);
    const inMenu = (dialog: PlacedDialog, action: string) =>
        dialog.tb.domNode.querySelector<HTMLElement>(`.actions-menu-button .tool-item[data-action='${action}']`);

    it("has the buttons also as items of the actions menu, for the style sheet to show in a narrow title bar", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new StayingDialog({}).initAsync();
        dialog.dialogOpen(true);
        const button = inToolbar(dialog, "invoice");
        expect(button.classList.contains("in-menu-when-narrow")).toBe(true);
        expect(button.classList.contains("in-actions-menu")).toBe(false);
        const item = inMenu(dialog, "invoice");
        expect(item).not.toBeNull();
        expect(item.parentElement.classList.contains("tool-item-when-narrow")).toBe(true);
        expect((item.parentElement as HTMLElement).hidden).toBe(false);
        dialog.destroy();
    });

    it("leaves out a button with inActionsMenu false, and the buttons of the footer", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new StayingDialog({}).initAsync();
        dialog.dialogOpen(true);
        expect(inToolbar(dialog, "ship").classList.contains("in-menu-when-narrow")).toBe(false);
        expect(inMenu(dialog, "ship")).toBeNull();
        expect(dialog.footer.querySelector(".save-and-close-button").classList.contains("in-menu-when-narrow")).toBe(false);
        expect(inMenu(dialog, "save-and-close")).toBeNull();
        dialog.destroy();
    });

    it("marks a divider that is only needed with those items", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new StayingDialog({}).initAsync();
        dialog.dialogOpen(true);
        const menu = dialog.tb.domNode.querySelector(".actions-menu-button > .dropdown-menu");
        const lis = Array.from(menu.children) as HTMLElement[];
        const shownWide = lis.filter(x => !x.hidden && !x.classList.contains("tool-item-when-narrow"));
        // what is shown in a wide title bar neither starts nor ends with a divider, nor has two in a row
        expect(shownWide[0]?.classList.contains("tool-item-divider") ?? false).toBe(false);
        expect(shownWide[shownWide.length - 1]?.classList.contains("tool-item-divider") ?? false).toBe(false);
        expect(shownWide.some((x, i) => i > 0 && x.classList.contains("tool-item-divider") &&
            shownWide[i - 1].classList.contains("tool-item-divider"))).toBe(false);
        const button = dialog.tb.domNode.querySelector(".actions-menu-button");
        expect(button.classList.contains("no-items")).toBe(false);
        expect(button.classList.contains("no-items-when-wide")).toBe(shownWide.length === 0);
        dialog.destroy();
    });

    it("leaves the toolbar above the form as it is", async () => {
        const dialog = await new StayingDialog({}).initAsync();
        dialog.dialogOpen(true);
        expect(inToolbar(dialog, "invoice").classList.contains("in-menu-when-narrow")).toBe(false);
        expect(dialog.tb.domNode.querySelector(".actions-menu-button")).toBeNull();
        dialog.destroy();
    });
});

describe("dialog title content and subtitle", () => {
    class TitledDialog extends PlacedDialog {
        sub: any = null;
        protected override getEntityTitle() {
            return <>Order <b>11063</b> <span class="badge">Shipped</span></> as unknown as DocumentFragment;
        }
        protected override getEntitySubtitle() { return this.sub; }
        update() { this.updateTitle(); }
    }

    it("shows an element title and a subtitle, also when they are set before the dialog opens", async () => {
        const dialog = await new TitledDialog({}).initAsync();
        dialog.sub = "Bottom-Dollar Markets";
        dialog.update();
        expect(dialog.dialogTitle).toBe("Order 11063 Shipped");
        dialog.dialogOpen(true);
        const titlebar = dialog.domNode.closest(".s-Panel").querySelector(".panel-titlebar");
        expect(titlebar.querySelector(".panel-titlebar-text .badge").textContent).toBe("Shipped");
        expect(titlebar.querySelector(":scope > .subtitle-text").textContent).toBe("Bottom-Dollar Markets");
        expect(titlebar.classList.contains("has-subtitle")).toBe(true);

        dialog.sub = <span class="x">Other</span>;
        dialog.update();
        expect(titlebar.querySelectorAll(".subtitle-text").length).toBe(1);
        expect(titlebar.querySelector(".subtitle-text .x")).not.toBeNull();
        expect(titlebar.querySelector(".panel-titlebar-text .badge")).not.toBeNull();

        dialog.sub = null;
        dialog.update();
        expect(titlebar.querySelector(".subtitle-text")).toBeNull();
        expect(titlebar.classList.contains("has-subtitle")).toBe(false);

        dialog.dialogTitle = "Plain";
        expect(titlebar.querySelector(".panel-titlebar-text").textContent).toBe("Plain");
        expect(dialog.dialogTitle).toBe("Plain");
        dialog.destroy();
    });
});

describe("label placement of the form", () => {
    it("is passed to the property grid by entity and property dialogs", async () => {
        const { EntityDialog } = await import("./entitydialog");
        const { PropertyDialog } = await import("./propertydialog");
        for (const base of [EntityDialog, PropertyDialog] as any[]) {
            class D extends base {
                declare propertyItemsData: any;
                opt() { this.propertyItemsData = { items: [], labelPlacement: "top" }; return (this as any).getPropertyGridOptions(); }
            }
            expect(D.prototype.opt.call(Object.create(D.prototype)).labelPlacement).toBe("top");
        }
    });

    describe("save hotkey hint", () => {
        const hintOf = (dialog: PlacedDialog) => dialog.footer?.querySelector<HTMLElement>(":scope > .s-dialog-keys");

        beforeEach(() => {
            addLocalText({ "Controls.EntityDialog.SaveHotkeyHint": "{0} to save" });
            (window as any)["Mousetrap"] = () => ({ bind: vi.fn(), unbind: vi.fn(), reset: vi.fn() });
        });

        afterEach(() => {
            delete (window as any)["Mousetrap"];
        });

        it("tells the hotkey of the save button beside the buttons of the footer", async () => {
            EntityDialog.defaultOptions.buttonPlacement = true;
            const dialog = await new PlacedDialog({}).initAsync();
            dialog.load({ ID: 5 }, () => { });
            const hint = hintOf(dialog);
            expect(hint).not.toBeNull();
            // Ctrl+S, which saves in every dialog, and the one of the button itself is in its tooltip
            expect(hint.textContent).toBe("CtrlS to save");
            expect(Array.from(hint.querySelectorAll("kbd")).map(x => x.textContent)).toEqual(["Ctrl", "S"]);
            expect(Array.from(hint.children).every(x => x.getAttribute("aria-hidden") === "true")).toBe(true);
            expect(hint.hidden).toBe(false);
            expect(dialog.footer.firstElementChild).toBe(hint);
            expect(dialog.footer.classList.contains("s-has-keys")).toBe(true);
            // it is created once
            dialog.load({ ID: 6 }, () => { });
            expect(dialog.footer.querySelectorAll(".s-dialog-keys").length).toBe(1);
            dialog.destroy();
        });

        it("has the apply changes button in it, which is also in the footer for where it is not shown", async () => {
            addLocalText({
                "Controls.EntityDialog.SaveHotkeyHint": "{0} to [save]",
                "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "{0} to [save & keep open]"
            });
            EntityDialog.defaultOptions.buttonPlacement = true;
            try {
                const dialog = await new PlacedDialog({}).initAsync();
                dialog.load({ ID: 5 }, () => { });
                expect(actions(dialog.footer)).toEqual([CommonActionKeys.Cancel, CommonActionKeys.ApplyChanges, CommonActionKeys.SaveAndClose]);
                const clicked = vi.spyOn(dialog.tb as any, "clickHotkeyButton").mockReturnValue(null);
                const link = hintOf(dialog).querySelector("button");
                expect(link.closest("[aria-hidden]")).toBeNull();
                expect(link.textContent).toBe("save & keep open");
                link.click();
                expect(clicked).toHaveBeenCalledExactlyOnceWith("mod+s");
                // the style sheet hides the button with this class, where the hint is shown
                expect(dialog.footer.classList.contains("s-apply-in-hint")).toBe(true);
                (dialog as any).applyChangesButton.hide();
                (dialog as any).updateSaveHotkeyHint();
                expect(dialog.footer.classList.contains("s-apply-in-hint")).toBe(false);
                dialog.destroy();

                class ToolbarDialog extends PlacedDialog {
                    protected override getApplyChangesPlacement(): "toolbar" { return "toolbar"; }
                }
                const other = await new ToolbarDialog({}).initAsync();
                other.load({ ID: 5 }, () => { });
                expect(actions(other.footer)).toEqual([CommonActionKeys.Cancel, CommonActionKeys.SaveAndClose]);
                expect(hintOf(other).querySelector(".s-save-link")).toBeNull();
                other.destroy();
            }
            finally {
                addLocalText({ "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "" });
            }
        });

        it("tells whether the hotkey keeps the dialog open, also when the dialog hides its buttons itself", async () => {
            addLocalText({
                "Controls.EntityDialog.SaveHotkeyHint": "{0} to [save]",
                "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "{0} to [save & keep open]"
            });
            try {
                EntityDialog.defaultOptions.buttonPlacement = true;
                class HidingDialog extends PlacedDialog {
                    hides = false;
                    override updateInterface() {
                        super.updateInterface();
                        this.hides && this.applyChangesButton.hide();
                    }
                }
                const dialog = await new HidingDialog({}).initAsync();
                dialog.load({ ID: 5 }, () => { });
                expect(hintOf(dialog).textContent).toBe("CtrlS to save & keep open");
                dialog.hides = true;
                dialog.load({ ID: 6 }, () => { });
                await Promise.resolve();
                expect(hintOf(dialog).textContent).toBe("CtrlS to save");
                dialog.hides = false;
                dialog.load({ ID: 7 }, () => { });
                await Promise.resolve();
                expect(hintOf(dialog).textContent).toBe("CtrlS to save & keep open");
                expect(dialog.footer.querySelectorAll(".s-dialog-keys").length).toBe(1);
                dialog.destroy();
            }
            finally {
                addLocalText({ "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "" });
            }
        });

        it("has a working link when an override passes only the hotkey", async () => {
            addLocalText({
                "Controls.EntityDialog.SaveHotkeyHint": "{0} to [save]",
                "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "{0} to [save & keep open]"
            });
            EntityDialog.defaultOptions.buttonPlacement = true;
            class OldOverrideDialog extends PlacedDialog {
                protected override getSaveHotkeyHint(hotkey: string) { return super.getSaveHotkeyHint(hotkey); }
            }
            const dialog = await new OldOverrideDialog({}).initAsync();
            dialog.load({ ID: 5 }, () => { });
            const link = hintOf(dialog).querySelector<HTMLElement>(".s-save-link");
            expect(link.textContent).toBe("save & keep open");
            expect(link.hasAttribute("aria-hidden")).toBe(false);
            const clicked = vi.spyOn(dialog.tb as any, "clickHotkeyButton").mockReturnValue(null);
            link.click();
            expect(clicked).toHaveBeenCalledTimes(1);
            dialog.destroy();
        });

        it("follows the state of the actions, and shows that it saves", async () => {
            addLocalText({
                "Controls.EntityDialog.SaveHotkeyHint": "{0} to [save]",
                "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "{0} to [save & keep open]"
            });
            EntityDialog.defaultOptions.buttonPlacement = true;
            try {
                const dialog = await new PlacedDialog({}).initAsync();
                dialog.load({ ID: 5 }, () => { });
                await Promise.resolve();
                const oldLink = hintOf(dialog).querySelector<HTMLElement>(".s-save-link");
                dialog.tb.setActionHidden(CommonActionKeys.ApplyChanges, true);
                expect(hintOf(dialog).textContent).toBe("CtrlS to save");
                const clicked = vi.spyOn(dialog.tb as any, "clickHotkeyButton").mockReturnValue(null);
                oldLink.click();
                expect(clicked).not.toHaveBeenCalled();

                dialog.tb.setActionHidden(CommonActionKeys.ApplyChanges, null);
                expect(hintOf(dialog).textContent).toBe("CtrlS to save & keep open");
                // hiding only the save button leaves the link, as that is for the other button
                dialog.tb.setActionHidden(CommonActionKeys.SaveAndClose, true);
                expect(dialog.footer.classList.contains("s-apply-in-hint")).toBe(true);

                let done: () => void;
                vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(r => done = () => r(new Response("{}", { headers: { "Content-Type": "application/json" } }))) as any);
                const saving = (dialog as any).saveHandler({ url: "~/Services/Test/Update", blockUI: false }, null, "apply-changes");
                const link = hintOf(dialog).querySelector(".s-save-link");
                expect(link.getAttribute("aria-busy")).toBe("true");
                done();
                await saving;
                expect(link.hasAttribute("aria-busy")).toBe(false);
                dialog.destroy();

                addLocalText({ "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "{0} to save & keep open" });
                const plain = await new PlacedDialog({}).initAsync();
                plain.load({ ID: 5 }, () => { });
                expect(hintOf(plain).textContent).toBe("CtrlS to save & keep open");
                expect(plain.footer.classList.contains("s-apply-in-hint")).toBe(false);
                plain.destroy();
            }
            finally {
                addLocalText({ "Controls.EntityDialog.SaveAndKeepOpenHotkeyHint": "" });
            }
        });

        it("tells what the save button does and its own hotkey in its tooltip", async () => {
            addLocalText({ "Controls.EntityDialog.SaveButton": "Save", "Controls.EntityDialog.SaveAndCloseHint": "Save and close the dialog" });
            const titleOf = (dialog: PlacedDialog) => {
                const button = (dialog as any).saveAndCloseButton.getNode() as HTMLElement;
                expect(button.title).toBe("");
                return button.querySelector<HTMLElement>(".button-inner").title;
            };
            for (const split of [false, true]) {
                EntityDialog.defaultOptions.saveSplitButton = split;
                const dialog = await new PlacedDialog({}).initAsync();
                dialog.load({ ID: 5 }, () => { });
                dialog.load({ ID: 6 }, () => { });
                expect(titleOf(dialog)).toBe("Save and close the dialog (Ctrl+Shift+Enter)");
                dialog.destroy();
            }
            EntityDialog.defaultOptions.saveSplitButton = null;

            class SendDialog extends PlacedDialog {
                protected override getToolbarButtons() {
                    const buttons = super.getToolbarButtons();
                    buttons.find(x => x.action === CommonActionKeys.SaveAndClose).title = "Send";
                    return buttons;
                }
            }
            const send = await new SendDialog({}).initAsync();
            send.load({ ID: 5 }, () => { });
            expect(titleOf(send)).toBe("Send (Ctrl+Shift+Enter)");
            send.destroy();

            delete (window as any)["Mousetrap"];
            const noKeys = await new PlacedDialog({}).initAsync();
            noKeys.load({ ID: 5 }, () => { });
            expect(titleOf(noKeys)).toBe("Save and close the dialog");
            noKeys.destroy();
        });

        it("follows the hotkey that the dialog gives its save button", async () => {
            EntityDialog.defaultOptions.buttonPlacement = true;
            class OtherKeyDialog extends PlacedDialog {
                protected override getToolbarButtons() {
                    const buttons = super.getToolbarButtons();
                    buttons.find(x => x.action === CommonActionKeys.SaveAndClose).hotkey = "ctrl+shift+enter";
                    return buttons;
                }
            }
            const dialog = await new OtherKeyDialog({}).initAsync();
            dialog.load({ ID: 5 }, () => { });
            expect(Array.from(hintOf(dialog).querySelectorAll("kbd")).map(x => x.textContent)).toEqual(["Ctrl", "Shift", "Enter"]);
            dialog.destroy();

            // the save button of a split button
            EntityDialog.defaultOptions.saveSplitButton = true;
            const split = await new PlacedDialog({}).initAsync();
            split.load({ ID: 5 }, () => { });
            expect(hintOf(split).textContent).toBe("CtrlS to save");
            split.destroy();
            EntityDialog.defaultOptions.saveSplitButton = null;

            class OwnHintDialog extends PlacedDialog {
                protected override getSaveHotkeyHint() { return <>Press <kbd>F9</kbd></>; }
            }
            const own = await new OwnHintDialog({}).initAsync();
            own.load({ ID: 5 }, () => { });
            expect(hintOf(own).textContent).toBe("Press F9");
            // there is no link in it, so the button itself is shown
            expect(own.footer.classList.contains("s-apply-in-hint")).toBe(false);
            own.destroy();
        });

        it("is hidden while the record can't be saved", async () => {
            EntityDialog.defaultOptions.buttonPlacement = true;
            const dialog = await new PlacedDialog({}).initAsync();
            dialog.load({ ID: 5 }, () => { });
            expect(hintOf(dialog).hidden).toBe(false);
            dialog.readOnly = true;
            expect(hintOf(dialog).hidden).toBe(true);
            expect(dialog.footer.classList.contains("s-has-keys")).toBe(false);
            dialog.readOnly = false;
            expect(hintOf(dialog).hidden).toBe(false);
            dialog.destroy();
        });

        it("is not there without the hotkeys, the footer buttons, or when the dialog tells so", async () => {
            const plain = await new PlacedDialog({}).initAsync();
            plain.load({ ID: 5 }, () => { });
            expect(plain.domNode.querySelector(".s-dialog-keys")).toBeNull();
            plain.destroy();

            EntityDialog.defaultOptions.buttonPlacement = true;
            class NoHintDialog extends PlacedDialog {
                protected override getSaveHotkeyHint(): any { return null; }
            }
            const none = await new NoHintDialog({}).initAsync();
            none.load({ ID: 5 }, () => { });
            expect(hintOf(none)).toBeNull();
            expect(none.footer.classList.contains("s-has-keys")).toBe(false);
            none.destroy();

            delete (window as any)["Mousetrap"];
            const noKeys = await new PlacedDialog({}).initAsync();
            noKeys.load({ ID: 5 }, () => { });
            expect(hintOf(noKeys)).toBeNull();
            noKeys.destroy();
        });
    });
});
